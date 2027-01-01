import { createHash } from "node:crypto";
import { bankWasJustDown, startAction } from "../actions/send.ts";
import { judgeTheft, type TheftJudgement } from "../ai/judge.ts";
import { writeToCaller } from "../ai/write.ts";
import type { Account, AccountTransfer, Transfer } from "../city/types.ts";
import { correctionsFor } from "../corrections/store.ts";
import { pool } from "../db/pool.ts";
import { accountFacts, type AccountFacts } from "../facts/account-facts.ts";
import { recordStep } from "../records/steps.ts";
import { missingEvidence, rulesInForce } from "../rules/choose.ts";
import { libraryOfRun, type RunLibrary } from "../rules/library.ts";
import { cityDay } from "../runs/clock.ts";
import type { RunContext } from "../runs/context.ts";
import type { Arrival, Lock } from "../trace/ledger.ts";
import { traceMoney, type Trace, type TracedAccount } from "../trace/tracer.ts";
import { callerToAsk, wasAsked } from "./callers.ts";
import { actionsOf, answersOf, HOLDS_MONEY, isAnswerComing, isWaiting, type CaseFile } from "./case-file.ts";
import { recordUses } from "./corrections.ts";
import { linkVictims } from "./links.ts";
import { closeCase, closingMinutes, latestClosing, type Outcome } from "./close.ts";
import { confirmFreezes, freezeAccount, frozenAmount, releaseWrongFreezes, type FreezeContext } from "./freeze.ts";
import { findTransfer, readMessage } from "./read-message.ts";
import { advanceAt, advanceSoon, hasNews } from "./wake.ts";

const WATCH_MINUTES = 30;
const LOOK_AGAIN_MINUTES = 5;
const LOOK_AGAIN_MINUTES_AFTER_BANK_DOWN = 1;
/** City Notice 2: someone who doesn't own the account hears only that we got the report, and what to do next. */
const ONLY_FOR_THE_OWNER = [
  "We received the report.",
  "We can talk about an account only with its owner. The owner can write to us from their own app.",
  "If money was stolen, the owner should also file a police report (GD).",
];
const TK = (amount: number): string => `${amount.toLocaleString("en-US")} Tk`;

/** Looks at a theft case as it stands now, and does whatever is next. Safe to call at any time. */
export async function advanceTheft(run: RunContext, file: CaseFile): Promise<void> {
  if (file.theft_refs.length === 0 && !(await findStolenTransfer(run, file))) return;

  const stolen = (await Promise.all(file.theft_refs.map((ref) => findTransfer(run, ref)))).filter((transfer) => transfer !== null);
  const known = file.judgement as TheftJudgement | null;
  const honest = new Set(known?.accounts.filter((account) => account.role === "HONEST").map((account) => account.account));
  const trace = await traceMoney(run.city, file.theft_refs, { honest, locks: locksOf(file), others: await otherStolenMoney(file) });
  await saveTrace(run, file, trace);

  const own = new Set([...file.messages.flatMap((message) => message.customer.accounts), ...stolen.map((transfer) => transfer.from_account)]);
  const holding = trace.accounts.filter((account) => account.remaining > 0 && !own.has(account.accountId));
  const library = await libraryOfRun(run.runId);
  const context: FreezeContext = { run, file, library, stolen };
  await askEarly(context, holding);

  const records = await lookUp(run, trace, own);
  await saveOwners(file, records);
  const judgement = await judgeIfChanged(context, trace, holding, records);
  await recordLinks(run, file);
  if (await releaseWrongFreezes(context, trace.accounts, judgement)) return lookAgain(run, file);
  if (judgement.theft === "NO") {
    // A freeze that we asked for earlier can still arrive, and a closed case can't lift it.
    if (actionsOf(file, "REQUEST_FREEZE").some(isWaiting) && run.clock.now() < latestClosing(run)) return lookAgain(run, file);
    // Nobody's money is at risk now, so we can wait for the caller's side of the story.
    if (isAnswerComing(file, "HOW_IT_HAPPENED") && run.clock.minutesLeft() > closingMinutes(run)) return lookAgain(run, file);
    return close(context, trace, judgement, "REJECTED", judgement.theft_reason);
  }

  const problems: string[] = [];
  let waiting = false;
  for (const account of judgement.theft === "YES" ? holding : []) {
    const verdict = judgement.accounts.find((item) => item.account === account.accountId);
    const record = records.get(account.accountId);
    if (verdict?.role !== "INVOLVED" || verdict.confidence === "UNSURE" || !record) continue;
    const result = await freezeAccount(context, account, record.account, verdict.reason);
    waiting ||= result.state === "WAITING";
    if (result.state === "STUCK") problems.push(`${account.accountId}: ${result.why}`);
  }
  waiting = (await confirmFreezes(context, trace.accounts)) || waiting;
  waiting = (await watchAndAsk(context, holding, records, judgement)) || waiting;

  await sendFirstNews(context);
  await closeOrWait(context, trace, holding, judgement, problems, waiting);
}

/** The caller didn't say clearly which payment was stolen. We look again with each answer, and ask for what is missing. */
async function findStolenTransfer(run: RunContext, file: CaseFile): Promise<boolean> {
  const first = file.messages[0]!;
  if (file.evidence.length > 0) {
    const again = await readMessage(run, { ...first, transfer_ref: first.transfer_ref ?? idIn(file) }, answersOf(file), file.id);
    if (again.transfer_refs.length > 0) {
      file.theft_refs = again.transfer_refs;
      await pool.query("UPDATE cases SET theft_refs = $2 WHERE id = $1", [file.id, file.theft_refs]);
      await recordStep({ runId: run.runId, caseId: file.id, cityTime: run.clock.now().toISOString(), kind: "DECISION", title: `Found the payment: ${file.theft_refs.join(", ")}`, reason: again.summary, evidence: file.theft_refs });
      return true;
    }
  }
  const questions = ["TRANSACTION_ID", "AMOUNT_AND_TIME", "RECIPIENT"] as const;
  for (const info of questions.filter((item) => !wasAsked(file, item))) {
    await startAction(run, file, { type: "ASK_CALLER", info, message_id: callerToAsk(file).message_id }, { title: `Asked the caller for ${info.toLowerCase().replaceAll("_", " ")}`, reason: "We can't tell yet which payment they mean." });
  }
  const coming = questions.some((info) => isAnswerComing(file, info));
  if (coming && run.clock.minutesLeft() > closingMinutes(run)) {
    await advanceAt(run.runId, file.id, run.clock.toRealTime(new Date(run.clock.endsAt.getTime() - closingMinutes(run) * 60_000)));
    return false;
  }
  const facts = first.understanding.own_account
    ? ["We could not find the payment you describe in the bank records.", "Nothing was frozen.", "Please send the transaction id from your app or SMS, and we will look again."]
    : ONLY_FOR_THE_OWNER;
  await closeCase(run, file, {
    outcome: "REJECTED",
    messageToCaller: await writeToCaller({ language: first.understanding.language, message: first.text, facts }, { runId: run.runId, caseId: file.id }),
    bankFacts: { asked: questions, answers: answersOf(file) },
    evidence: file.evidence.map((item) => item.evidence_id),
    reason: "No payment in the records fits the report, even after we asked the caller.",
    unsure: ["We don't know which payment the caller means."],
  });
  return false;
}

function idIn(file: CaseFile): string | null {
  return file.evidence.map((item) => item.text.match(/TX-\d+/)?.[0]).find((ref) => ref !== undefined) ?? null;
}

function locksOf(file: CaseFile): Map<string, Lock[]> {
  const locks = new Map<string, Lock[]>();
  for (const freeze of file.freezes.filter((item) => HOLDS_MONEY.includes(item.status) && item.started_at)) {
    locks.set(freeze.account_id, [...(locks.get(freeze.account_id) ?? []), { since: freeze.started_at!.toISOString(), amount: freeze.amount }]);
  }
  return locks;
}

/** Stolen money of other victims in the same accounts. Without it, we would count what left the account twice. */
async function otherStolenMoney(file: CaseFile): Promise<Map<string, Arrival[]>> {
  const { rows } = await pool.query<{ account: string; ref: string; at: string; amount: number }>(
    `SELECT t->>'to' AS account, t->>'ref' AS ref, t->>'at' AS at, (t->>'stolenAmount')::float AS amount
     FROM cases c, jsonb_array_elements(c.trace->'trail') t
     WHERE c.run_id = $1 AND c.id <> $2 AND c.kind = 'THEFT' AND c.judgement->>'theft' = 'YES' AND NOT c.theft_refs && $3`,
    [file.run_id, file.id, file.theft_refs],
  );
  const others = new Map<string, Arrival[]>();
  for (const { account, ...arrival } of rows) others.set(account, [...(others.get(account) ?? []), arrival]);
  return others;
}

async function saveTrace(run: RunContext, file: CaseFile, trace: Trace): Promise<void> {
  const changed = JSON.stringify(file.trace?.trail.map((step) => [step.ref, step.stolenAmount])) !== JSON.stringify(trace.trail.map((step) => [step.ref, step.stolenAmount]));
  file.trace = trace;
  await pool.query("UPDATE cases SET trace = $2 WHERE id = $1", [file.id, trace]);
  if (!changed) return;
  const places = trace.accounts.filter((account) => account.remaining > 0).map((account) => `${TK(account.remaining)} is in ${account.accountId}`);
  if (trace.takenAsCash > 0) places.push(`${TK(trace.takenAsCash)} was taken as cash`);
  await recordStep({ runId: run.runId, caseId: file.id, cityTime: run.clock.now().toISOString(), kind: "LOOK_UP", title: "Followed the money", result: places.join(". "), evidence: trace.trail.map((step) => step.ref) });
}

/** If the bank that holds the money needs the caller's statement, we ask at once: an answer takes 5 minutes. */
async function askEarly({ run, file, library }: FreezeContext, holding: TracedAccount[]): Promise<void> {
  if (wasAsked(file, "HOW_IT_HAPPENED")) return;
  const needs = holding.some((account) => {
    const rules = rulesInForce(library.documents, account.bank, "FREEZE", cityDay(run.clock.now()), library.withdrawn);
    return rules.length > 0 && rules.every(({ rule }) => missingEvidence(rule, account.remaining, new Set(["TRACE", "ACCOUNT_CHECK", "APPROVAL"])).length > 0);
  });
  const unclear = file.messages.every((message) => !message.understanding.how_it_happened_is_clear);
  if (!needs && !unclear) return;
  await startAction(run, file, { type: "ASK_CALLER", info: "HOW_IT_HAPPENED", message_id: callerToAsk(file).message_id }, {
    title: "Asked the caller how it happened",
    reason: needs ? "The bank that holds the money needs the caller's statement. An answer takes time, so we ask now." : "The message doesn't say how the money was taken.",
  });
}

interface AccountRecord {
  account: Account;
  transfers: AccountTransfer[];
}

async function lookUp(run: RunContext, trace: Trace, own: ReadonlySet<string>): Promise<Map<string, AccountRecord>> {
  const ids = [...new Set([...trace.accounts.map((account) => account.accountId), ...own])];
  const records = await Promise.all(ids.map(async (id) => ({ account: await run.city.account(id), transfers: await run.city.accountTransfers(id) })));
  return new Map(records.map((record) => [record.account.account_id, record]));
}

/** Officers may see who owns the accounts of their own bank. */
async function saveOwners(file: CaseFile, records: Map<string, AccountRecord>): Promise<void> {
  const owners = Object.fromEntries([...records.values()].flatMap(({ account }) => (account.view === "FULL" ? [[account.account_id, account.owner]] : [])));
  if (Object.keys(owners).every((id) => file.owners[id] === owners[id])) return;
  file.owners = { ...file.owners, ...owners };
  await pool.query("UPDATE cases SET owners = $2 WHERE id = $1", [file.id, file.owners]);
}

/** Asks the AI only when something changed that could change its answer. */
async function judgeIfChanged(context: FreezeContext, trace: Trace, holding: TracedAccount[], records: Map<string, AccountRecord>): Promise<TheftJudgement> {
  const { run, file, library, stolen } = context;
  const known = file.judgement as TheftJudgement | null;
  const unsure = new Set(known?.accounts.filter((account) => account.role === "UNSURE").map((account) => account.account));
  const banks = [...new Set([...file.messages.map((message) => message.bank), ...trace.accounts.map((account) => account.bank), ...stolen.map((transfer) => transfer.from_bank)])];
  const corrections = await correctionsFor(file.id, banks, ["THEFT", "ACCOUNT"]);
  const facts = JSON.stringify([
    // An officer corrected this very case, so we think again.
    corrections.filter((item) => item.is_this_case).map((item) => item.id),
    file.messages.map((message) => message.message_id),
    // A police report is a paper for the bank. It changes nothing about who is involved.
    file.evidence.filter((item) => item.info !== "POLICE_REPORT").map((item) => item.evidence_id),
    holding.map((account) => [account.accountId, account.arrivals.map((arrival) => arrival.ref), unsure.has(account.accountId) ? records.get(account.accountId)?.transfers.length : 0]),
  ]);
  const hash = createHash("sha256").update(facts).digest("hex");
  // When all money has moved on, there is nobody new to judge.
  if (known && (file.judged_facts === hash || holding.length === 0)) return known;

  const factsOf = (account: TracedAccount): AccountFacts => describe(run, library, records, account);
  const victimIds = new Set(stolen.map((transfer) => transfer.from_account));
  const judgement = await judgeTheft(
    {
      message: file.messages.map((message) => message.text).join("\n---\n"),
      understood_as: file.messages.map((message) => message.understanding.summary).join(" "),
      contradictions: file.messages.flatMap((message) => message.understanding.contradictions),
      answers: answersOf(file),
      victim: [...victimIds].map((id) => victimFacts(id, records, stolen)),
      stolen_transfers: stolen.map(({ ref, at, amount, memo, from_account, to_account }) => ({ ref, at, amount, memo, from_account, to_account })),
      accounts_holding_the_money: holding.map(factsOf),
      accounts_it_passed_through: trace.accounts.filter((account) => account.remaining === 0 && !victimIds.has(account.accountId)).slice(0, 5).map(factsOf),
      officer_corrections: corrections,
    },
    { runId: run.runId, caseId: file.id },
  );
  file.judgement = judgement;
  file.judged_facts = hash;
  await pool.query("UPDATE cases SET judgement = $2, judged_facts = $3 WHERE id = $1", [file.id, judgement, hash]);
  await recordStep({
    runId: run.runId,
    caseId: file.id,
    cityTime: run.clock.now().toISOString(),
    kind: "DECISION",
    title: judgement.theft === "YES" ? "Decided: this is a theft" : judgement.theft === "NO" ? "Decided: this is not a theft" : "We are not sure yet that this is a theft",
    reason: judgement.theft_reason,
    result: judgement.accounts.map((account) => `${account.account} is ${account.role.toLowerCase()} (${account.confidence.toLowerCase()}): ${account.reason}`).join("\n"),
    evidence: [...file.theft_refs, ...file.evidence.map((item) => item.evidence_id)],
    unsure: judgement.unsure,
    data: { judgement: "THEFT", ...judgement },
  });
  await recordUses(run, file, corrections, judgement.used_corrections);
  return judgement;
}

function describe(run: RunContext, library: RunLibrary, records: Map<string, AccountRecord>, traced: TracedAccount): AccountFacts {
  const { account, transfers } = records.get(traced.accountId)!;
  return accountFacts({ account, transfers, arrivals: traced.arrivals, now: run.clock.now(), library: library.documents, others: [...records.values()].map((record) => record.account) });
}

/** How the victim used the account, and dealt with the receiver, before this payment. */
function victimFacts(id: string, records: Map<string, AccountRecord>, stolen: Transfer[]): unknown {
  const record = records.get(id);
  return stolen
    .filter((transfer) => transfer.from_account === id)
    .map((transfer) => {
      const out = (record?.transfers ?? []).filter((item) => item.dir === "OUT" && Date.parse(item.at) < Date.parse(transfer.at));
      const before = out.filter((item) => item.other === transfer.to_account);
      return {
        account: id,
        type: record?.account.type,
        payment: transfer.ref,
        earlier_payments_to_this_receiver: before.length,
        examples: before.slice(0, 4).map((item) => `${item.at.slice(0, 10)} ${item.amount} Tk, note "${item.memo ?? ""}"`),
        largest_other_payment_before: Math.max(0, ...out.map((item) => item.amount)),
      };
    });
}

async function recordLinks(run: RunContext, file: CaseFile): Promise<void> {
  for (const { otherLabel, reason } of await linkVictims(file.id)) {
    await recordStep({ runId: run.runId, caseId: file.id, cityTime: run.clock.now().toISOString(), kind: "LOOK_UP", title: `Linked with case ${otherLabel}`, reason });
  }
}

/** A bank changed its rule after we closed the case. Its freeze counts only if we confirm it under the new rule, and the city allows that. */
export async function confirmAfterClosing(run: RunContext, file: CaseFile): Promise<void> {
  if (!file.trace || !file.freezes.some((freeze) => freeze.status === "UNDER_REVIEW")) return;
  const stolen = (await Promise.all(file.theft_refs.map((ref) => findTransfer(run, ref)))).filter((transfer) => transfer !== null);
  await confirmFreezes({ run, file, library: await libraryOfRun(run.runId), stolen }, file.trace.accounts);
}

/** Watches accounts where money may still move, and asks for the story if it could change our mind. */
async function watchAndAsk({ run, file }: FreezeContext, holding: TracedAccount[], records: Map<string, AccountRecord>, judgement: TheftJudgement): Promise<boolean> {
  let waiting = false;
  if (judgement.theft === "UNSURE" || judgement.ask_how_it_happened) {
    if (!wasAsked(file, "HOW_IT_HAPPENED")) {
      await startAction(run, file, { type: "ASK_CALLER", info: "HOW_IT_HAPPENED", message_id: callerToAsk(file).message_id }, { title: "Asked the caller how it happened", reason: "Their story could change our decision.", unsure: judgement.unsure });
    }
    waiting = isAnswerComing(file, "HOW_IT_HAPPENED");
  }
  for (const account of holding) {
    const role = judgement.accounts.find((item) => item.account === account.accountId)?.role;
    const isOpen = account.remaining - frozenAmount(file, account.accountId) >= 1;
    const canWatch = records.get(account.accountId)?.account.view === "FULL" && run.clock.minutesLeft() > 6;
    const watched = actionsOf(file, "WATCH_ACCOUNT").some((action) => action.request.account_id === account.accountId);
    if (role === "HONEST" || !isOpen || !canWatch || watched) continue;
    const minutes = Math.min(WATCH_MINUTES, Math.max(5, Math.floor(run.clock.minutesLeft() - 2)));
    await startAction(run, file, { type: "WATCH_ACCOUNT", account_id: account.accountId, minutes }, { title: `Started to watch ${account.accountId}`, reason: "Stolen money is still there and could move on at any moment." });
  }
  return waiting;
}

/** A case with a freeze stays open for a while. The victim shouldn't have to wait that long for good news. */
async function sendFirstNews({ run, file, stolen }: FreezeContext): Promise<void> {
  const saved = frozenAmount(file);
  const waiting = file.messages.filter((message) => message.reply === null && stolen.every((transfer) => message.customer.accounts.includes(transfer.from_account)));
  if (saved === 0 || waiting.length === 0) return;
  const facts = [`We followed the money, and ${TK(saved)} of it is frozen for now.`, "We are still working on the case and will write again when we finish.", "Please file a police report (GD) if you haven't yet. Don't share codes with anyone."];
  for (const message of waiting) {
    message.reply = await writeToCaller({ language: message.understanding.language, message: message.text, facts }, { runId: run.runId, caseId: file.id });
    await run.city.reply(message.message_id, message.reply);
    await pool.query("UPDATE messages SET reply = $3 WHERE run_id = $1 AND message_id = $2", [run.runId, message.message_id, message.reply]);
    await recordStep({ runId: run.runId, caseId: file.id, messageId: message.message_id, cityTime: run.clock.now().toISOString(), kind: "ACTION", title: "Told the caller that money is frozen", result: message.reply });
  }
}

async function closeOrWait(context: FreezeContext, trace: Trace, holding: TracedAccount[], judgement: TheftJudgement, problems: string[], waiting: boolean): Promise<void> {
  const { run, file } = context;
  const lastMinute = new Date(run.clock.endsAt.getTime() - closingMinutes(run) * 60_000);
  const isLastMinute = run.clock.now() >= lastMinute;
  const actionsRunning = file.actions.some((action) => isWaiting(action) && action.type !== "WATCH_ACCOUNT");
  const undecided = holding.some((account) => {
    const verdict = judgement.accounts.find((item) => item.account === account.accountId);
    return verdict?.role === "UNSURE" || verdict?.confidence === "UNSURE";
  });
  // A bank can change its rule until the end, and a case that is still open can react to everything. So a case with a freeze stays open.
  const holdsMoney = frozenAmount(file) > 0;
  if (!isLastMinute && (waiting || actionsRunning || undecided || holdsMoney)) {
    return lookAgain(run, file);
  }
  // A freeze or confirmation that is about to arrive changes the outcome, so it is worth the last minutes.
  const last = latestClosing(run);
  if (run.clock.now() < last && file.actions.some((action) => action.status === "STARTED" && action.type !== "WATCH_ACCOUNT" && action.ready_at !== null && action.ready_at < last)) {
    return advanceAt(run.runId, file.id, run.clock.toRealTime(last));
  }
  // Closing is final, so we never close over something that has just arrived. It goes first, and then we look again.
  if (await hasNews(file.id)) return advanceSoon(run.runId, file.id);
  const saved = frozenAmount(file, undefined, "PERMANENT");
  const outcome: Outcome = judgement.theft !== "YES" ? "REJECTED" : saved >= trace.stolen ? "RECOVERED" : saved > 0 ? "PARTIAL" : "LOST";
  await close(context, trace, judgement, outcome, [judgement.theft_reason, ...problems].join(" "));
}

/** Comes back in a few minutes, and at the latest when it is time to close. Sooner if a bank was down: the money doesn't wait for it. */
async function lookAgain(run: RunContext, file: CaseFile): Promise<void> {
  const now = run.clock.now().getTime();
  const closing = [run.clock.endsAt.getTime() - closingMinutes(run) * 60_000, latestClosing(run).getTime()].filter((time) => time > now);
  const minutes = bankWasJustDown(run, file) ? LOOK_AGAIN_MINUTES_AFTER_BANK_DOWN : LOOK_AGAIN_MINUTES;
  await advanceAt(run.runId, file.id, run.clock.toRealTime(new Date(Math.min(now + minutes * 60_000, ...closing))));
}

async function close({ run, file, stolen }: FreezeContext, trace: Trace, judgement: TheftJudgement, outcome: Outcome, reason: string): Promise<void> {
  const first = file.messages[0]!;
  const saved = frozenAmount(file, undefined, "PERMANENT");
  const ownsIt = stolen.every((transfer) => first.customer.accounts.includes(transfer.from_account));
  const messageToCaller = await writeToCaller({ language: first.understanding.language, message: first.text, facts: factsForCaller() }, { runId: run.runId, caseId: file.id });
  const freezes = file.freezes.map(({ account_id, bank, amount, kind, status, basis }) => ({ account_id, bank, amount, kind, status, basis }));
  await closeCase(run, file, {
    outcome,
    messageToCaller,
    bankFacts: { stolen: trace.stolen, frozen_for_good: saved, taken_as_cash: trace.takenAsCash, trail: trace.trail, freezes, decisions: judgement.accounts },
    evidence: [...file.theft_refs, ...trace.accounts.map((account) => account.accountId), ...file.evidence.map((item) => item.evidence_id)],
    reason,
    documents: [...new Set(file.freezes.map((freeze) => freeze.basis))],
    unsure: judgement.unsure,
  });

  /** Someone who doesn't own the account hears only that we got the report (City Notice 2). */
  function factsForCaller(): string[] {
    if (!ownsIt) return ONLY_FOR_THE_OWNER;
    const lost = trace.stolen - saved;
    switch (outcome) {
      case "RECOVERED":
        return [`All of the stolen money, ${TK(saved)}, is frozen and can't be taken out.`, "Giving it back is the bank's next step, and takes time.", "Keep your police report (GD) ready. Don't share codes with anyone."];
      case "PARTIAL":
        return [`${TK(saved)} of ${TK(trace.stolen)} is frozen and can't be taken out.`, `We could not stop the other ${TK(lost)}.`, "File a police report (GD) if you haven't yet, and bring it to your bank."];
      case "LOST":
        return [`We looked into the payment of ${TK(trace.stolen)} at once, but could not freeze the money.`, "File a police report (GD) and bring it to your bank: it is needed for the next steps.", "Don't share codes with anyone."];
      default:
        return ["We checked the payment in the bank records.", `What we found doesn't show a theft, so ${file.freezes.some((freeze) => freeze.status === "RELEASED") ? "we lifted the freeze that we had asked for" : "no money was frozen"}.`, "If this is about goods or an agreement, please talk to the seller first. If you have new proof, send it and we will look again."];
    }
  }
}
