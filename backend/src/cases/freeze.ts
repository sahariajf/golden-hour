import { neverArrived, startAction } from "../actions/send.ts";
import type { TheftJudgement } from "../ai/judge.ts";
import type { Account, AskInfo, Transfer } from "../city/types.ts";
import { channelAt, isBeingRead, missingEvidence, rulesInForce, type RuleInForce } from "../rules/choose.ts";
import type { RunLibrary } from "../rules/library.ts";
import type { EvidenceKind } from "../rules/types.ts";
import { cityDay, cityTimeOfDay } from "../runs/clock.ts";
import type { RunContext } from "../runs/context.ts";
import type { TracedAccount } from "../trace/tracer.ts";
import { actionsOf, HOLDS_MONEY, isWaiting, wasAsked, type CaseFile, type FreezeRow } from "./case-file.ts";
import { closingMinutes } from "./close.ts";
import { evidenceFor, kindsOf, pickEvidence, type EvidenceIds } from "./evidence.ts";

/** A freeze takes about 6 city minutes, and one that starts later can't finish. */
const MINUTES_FOR_A_FREEZE = 7;
/**
 * We renew a temporary freeze after this part of its time. In a practice run a freeze ended after 19 minutes, although the
 * document promised 30, and a renewal itself takes 6. So we don't wait for the last minutes.
 */
const RENEW_AFTER_PART = 1 / 3;
const MOST_REJECTIONS = 4;

const ASK_FOR: Partial<Record<EvidenceKind, AskInfo>> = { CALLER_STATEMENT: "HOW_IT_HAPPENED", POLICE_REPORT: "POLICE_REPORT" };

export interface FreezeContext {
  run: RunContext;
  file: CaseFile;
  library: RunLibrary;
  stolen: Transfer[];
}

/** WAITING: something is on its way. DONE: nothing more to freeze. STUCK: we can't do more, with the reason. */
export type FreezeState = { state: "WAITING" | "DONE" } | { state: "STUCK"; why: string };

/** Freezes the stolen money that is still in an account, by the rule of the bank that holds it. */
export async function freezeAccount(context: FreezeContext, traced: TracedAccount, account: Account, reason: string): Promise<FreezeState> {
  const { run, file, library, stolen } = context;
  const requests = actionsOf(file, "REQUEST_FREEZE").filter((action) => action.request.account_id === traced.accountId);
  const approvals = actionsOf(file, "ESCALATE").filter((action) => action.request.account_id === traced.accountId);
  if ([...requests, ...approvals].some(isWaiting)) return { state: "WAITING" };

  // Whatever else goes wrong, we never freeze more than was stolen.
  const leftToFreeze = stolen.reduce((sum, transfer) => sum + transfer.amount, 0) - frozenAmount(file);
  const needed = Math.min(traced.remaining - frozenAmount(file, traced.accountId), freeMoney(account), leftToFreeze);
  if (needed < 1) return { state: "DONE" };
  if (run.clock.minutesLeft() < MINUTES_FOR_A_FREEZE) return { state: "STUCK", why: "There was no time left for a freeze." };
  // The bank replaced a document a moment ago. A request under the old rule would be refused, so the new one is worth the wait.
  if (isBeingRead(library.beingRead, traced.bank)) {
    return run.clock.minutesLeft() > closingMinutes(run) ? { state: "WAITING" } : { state: "STUCK", why: `${traced.bank} changed its rule, and we could not read the new one in time.` };
  }

  const sent = requests.filter((action) => action.status !== "FAILED");
  const rejected = sent.filter((action) => action.result?.status === "REJECTED");
  const reasons = new Set(rejected.map((action) => action.result?.reason));
  if (rejected.length >= MOST_REJECTIONS) return { state: "STUCK", why: `The bank rejected our requests: ${[...reasons].join(", ")}.` };
  if (reasons.has("DUPLICATE_REQUEST")) return { state: "STUCK", why: "The bank takes no second request for this account." };

  const day = cityDay(run.clock.now());
  const invalid = new Set(rejected.filter((action) => action.result?.reason === "BASIS_INVALID").map((action) => action.request.basis));
  const rules = rulesInForce(library.documents, traced.bank, "FREEZE", day, library.withdrawn).filter(({ rule }) => !invalid.has(rule.cite));
  if (rules.length === 0) return { state: "STUCK", why: "No bank document in force allows this freeze." };

  const options = rules
    .filter(({ rule }) => !(rule.one_request_per_account && sent.length > 0))
    .map((item) => {
      const amount = Math.min(needed, item.rule.max_per_request ?? needed);
      const ids = evidenceFor(file, traced.accountId, traced.arrivals.map((arrival) => arrival.ref), amount, stolen);
      return { ...item, amount, ids, missing: missingEvidence(item.rule, amount, kindsOf(ids)) };
    });
  if (options.length === 0) return { state: "STUCK", why: "The bank takes only one request for each account in a case." };

  // A permanent freeze is better than a temporary one, if we have what it needs.
  const ready = options.filter((option) => option.missing.length === 0).sort((a, b) => Number(b.rule.freeze_kind === "PERMANENT") - Number(a.rule.freeze_kind === "PERMANENT"))[0];
  if (ready) {
    const channel = channelFor(context, traced.bank, rejected.at(-1)?.result?.reason === "WRONG_CHANNEL" ? rejected.at(-1)?.request.channel : null);
    const request = {
      type: "REQUEST_FREEZE" as const,
      account_id: traced.accountId,
      amount: ready.amount,
      basis: ready.rule.cite,
      evidence: pickEvidence(ready.rule, ready.amount, ready.ids, reasons.has("EVIDENCE_MISSING")),
      ...(channel ? { channel } : {}),
    };
    if (rejected.some((action) => sameRequest(action.request, request))) return { state: "STUCK", why: `The bank rejected this request: ${rejected.at(-1)?.result?.reason}.` };
    await startAction(run, file, request, {
      title: `Asked ${traced.bank} to freeze ${ready.amount} Tk on ${traced.accountId}`,
      reason: `${reason} Rule: ${ready.rule.condition}`,
      documents: [ready.documentId, ...(ready.rule.cite === ready.documentId ? [] : [ready.rule.cite])],
      evidence: request.evidence,
    });
    return { state: "WAITING" };
  }

  if (options.some((option) => option.missing.length === 1 && option.missing[0] === "APPROVAL")) {
    if (approvals.some((action) => action.result?.status === "REFUSED")) return { state: "STUCK", why: "A manager did not approve this amount." };
    await startAction(run, file, { type: "ESCALATE", account_id: traced.accountId, amount: needed, evidence: options[0]!.ids.TRACE ?? [] }, {
      title: `Asked ${traced.bank} to approve a freeze of ${needed} Tk`,
      reason: "The bank's rule needs an approval for this amount.",
      documents: [options[0]!.documentId],
      evidence: options[0]!.ids.TRACE,
    });
    return { state: "WAITING" };
  }
  const coming = await askForMissing(context, options.flatMap((option) => option.missing), options[0]!);
  return coming ? { state: "WAITING" } : { state: "STUCK", why: `The caller could not give what the bank needs: ${[...new Set(options.flatMap((option) => option.missing))].join(", ").toLowerCase().replaceAll("_", " ")}.` };
}

/** Makes temporary freezes permanent, and confirms freezes again after a rule changed. */
export async function confirmFreezes(context: FreezeContext, traced: TracedAccount[]): Promise<boolean> {
  const { run, file, library, stolen } = context;
  let waiting = false;
  for (const freeze of file.freezes.filter((item) => item.status === "UNDER_REVIEW" || (item.status === "ACTIVE" && item.kind === "TEMPORARY"))) {
    // A confirmation that was lost because the bank was down is no answer of the bank, so it doesn't count and can go again.
    const confirmations = actionsOf(file, "CONFIRM_FREEZE").filter((action) => action.request.freeze_id === freeze.freeze_id && !neverArrived(action));
    if (confirmations.some(isWaiting)) {
      waiting = true;
      continue;
    }
    // While the AI reads a document that the bank replaced, we don't know what a confirmation needs. The freeze is only kept alive.
    const reading = isBeingRead(library.beingRead, freeze.bank);
    if (reading) waiting = true;
    const rules = reading ? [] : confirmingRules(context, freeze);
    const arrivals = traced.find((account) => account.accountId === freeze.account_id)?.arrivals.map((arrival) => arrival.ref) ?? [];
    const ids = evidenceFor(file, freeze.account_id, arrivals, freeze.amount, stolen);
    const ready = rules.find(({ rule }) => missingEvidence(rule, freeze.amount, kindsOf(ids)).length === 0);
    if (ready) {
      const sendAll = confirmations.some((action) => action.result?.reason === "EVIDENCE_MISSING");
      const request = { type: "CONFIRM_FREEZE" as const, freeze_id: freeze.freeze_id, basis: ready.rule.cite, evidence: pickEvidence(ready.rule, freeze.amount, ids, sendAll) };
      if (!confirmations.some((action) => action.result?.status === "REJECTED" && sameRequest(action.request, request))) {
        await startAction(run, file, request, {
          title: `Asked ${freeze.bank} to make freeze ${freeze.freeze_id} permanent`,
          reason: freeze.status === "UNDER_REVIEW" ? "The bank changed the rule behind this freeze, so it must be confirmed under the new one." : ready.rule.condition,
          documents: [ready.documentId],
          evidence: request.evidence,
        });
        waiting = true;
        continue;
      }
    }
    const missing = rules.flatMap(({ rule }) => missingEvidence(rule, freeze.amount, kindsOf(ids)));
    if (rules[0] && (await askForMissing(context, missing, rules[0]))) waiting = true;
    if (await renewIfEnding(context, freeze, arrivals, ids)) waiting = true;
  }
  return waiting;

  function confirmingRules({ run: { clock } }: FreezeContext, freeze: FreezeRow): RuleInForce[] {
    const day = cityDay(clock.now());
    const confirm = rulesInForce(library.documents, freeze.bank, "CONFIRM", day, library.withdrawn);
    const permanent = rulesInForce(library.documents, freeze.bank, "FREEZE", day, library.withdrawn).filter(({ rule }) => rule.freeze_kind === "PERMANENT");
    return confirm.length ? confirm : permanent;
  }
}

async function renewIfEnding(context: FreezeContext, freeze: FreezeRow, arrivals: string[], ids: EvidenceIds): Promise<boolean> {
  const { run, file, library } = context;
  if (!freeze.started_at || !freeze.ends_at || freeze.kind !== "TEMPORARY") return false;
  const now = run.clock.now().getTime();
  const since = (freeze.renewed_at ?? freeze.started_at).getTime();
  const isDue = now - since >= (freeze.ends_at.getTime() - since) * RENEW_AFTER_PART;
  const isRenewing = actionsOf(file, "REQUEST_FREEZE").some((action) => action.request.account_id === freeze.account_id && isWaiting(action));
  if (isRenewing) return true;
  if (!isDue || run.clock.minutesLeft() < MINUTES_FOR_A_FREEZE) return false;
  const rule = rulesInForce(library.documents, freeze.bank, "FREEZE", cityDay(run.clock.now()), library.withdrawn).find((item) => item.rule.freeze_kind === "TEMPORARY");
  if (!rule || arrivals.length === 0) return false;
  const evidence = pickEvidence(rule.rule, freeze.amount, ids, false);
  await startAction(run, file, { type: "REQUEST_FREEZE", account_id: freeze.account_id, amount: freeze.amount, basis: rule.rule.cite, evidence }, {
    title: `Asked ${freeze.bank} to renew the temporary freeze on ${freeze.account_id}`,
    reason: "We can't make it permanent yet, and it must not end before that.",
    documents: [rule.documentId],
    evidence,
  });
  return true;
}

/** We changed our mind about an account or the whole theft: a wrong freeze hurts someone, so we lift it at once. */
export async function releaseWrongFreezes({ run, file, library }: FreezeContext, traced: TracedAccount[], judgement: TheftJudgement): Promise<boolean> {
  const honest = new Set(judgement.accounts.filter((account) => account.role === "HONEST").map((account) => account.account));
  let waiting = false;
  for (const freeze of file.freezes.filter((item) => HOLDS_MONEY.includes(item.status) && (judgement.theft === "NO" || honest.has(item.account_id)))) {
    const before = actionsOf(file, "RELEASE_FREEZE").filter((action) => action.request.freeze_id === freeze.freeze_id);
    if (before.some(isWaiting)) waiting = true;
    if (before.some((action) => action.status !== "FAILED")) continue;
    const rule = rulesInForce(library.documents, freeze.bank, "RELEASE", cityDay(run.clock.now()), library.withdrawn)[0];
    const arrivals = traced.find((account) => account.accountId === freeze.account_id)?.arrivals.map((arrival) => arrival.ref) ?? [];
    const evidence = [freeze.account_id, ...arrivals, ...file.evidence.slice(0, 1).map((item) => item.evidence_id)];
    const reason = judgement.accounts.find((account) => account.account === freeze.account_id && account.role === "HONEST")?.reason ?? judgement.theft_reason;
    await startAction(run, file, { type: "RELEASE_FREEZE", freeze_id: freeze.freeze_id, reason, evidence }, {
      title: `Asked ${freeze.bank} to lift our own freeze of ${freeze.amount} Tk on ${freeze.account_id}`,
      reason: `We changed our decision. ${reason}`,
      documents: rule ? [rule.documentId] : [],
      evidence,
    });
    waiting = true;
  }
  return waiting;
}

/** Asks for what a rule needs, each thing once. Returns whether something is still on its way. */
async function askForMissing({ run, file }: FreezeContext, missing: EvidenceKind[], { rule, documentId }: RuleInForce): Promise<boolean> {
  let coming = false;
  for (const info of new Set(missing.flatMap((kind) => ASK_FOR[kind] ?? []))) {
    if (!wasAsked(file, info)) {
      await startAction(run, file, { type: "ASK_CALLER", info, message_id: file.messages[0]!.message_id }, {
        title: `Asked the caller for ${info.toLowerCase().replaceAll("_", " ")}`,
        reason: `The bank's rule needs it: ${rule.condition}`,
        documents: [documentId],
      });
      coming = true;
    } else {
      coming ||= !file.evidence.some((item) => item.info === info) && actionsOf(file, "ASK_CALLER").some((action) => action.request.info === info && (isWaiting(action) || action.result?.status === "LATER"));
    }
  }
  return coming;
}

/** If the bank said that the channel was wrong, we believe the bank and not the document. */
function channelFor({ run, library }: FreezeContext, bank: string, wrong: string | null | undefined): string | undefined {
  const now = run.clock.now();
  const byRule = channelAt(library.documents, bank, cityDay(now), cityTimeOfDay(now), library.withdrawn);
  if (wrong === null) return byRule;
  return wrong ? undefined : "NIGHT";
}

export function frozenAmount(file: CaseFile, accountId?: string, kind?: FreezeRow["kind"]): number {
  return file.freezes
    .filter((freeze) => HOLDS_MONEY.includes(freeze.status) && (!accountId || freeze.account_id === accountId) && (!kind || freeze.kind === kind))
    .reduce((sum, freeze) => sum + freeze.amount, 0);
}

/** Money in the account that isn't frozen yet. At an unconnected bank we can't see it. */
function freeMoney(account: Account): number {
  if (account.view === "LIMITED") return Number.POSITIVE_INFINITY;
  const frozen = account.freezes.filter((freeze) => HOLDS_MONEY.includes(freeze.status)).reduce((sum, freeze) => sum + freeze.amount, 0);
  return account.balance - frozen;
}

function sameRequest(a: object, b: object): boolean {
  const flat = (request: object) => JSON.stringify(Object.entries(request).sort(([x], [y]) => x.localeCompare(y)));
  return flat(a) === flat(b);
}
