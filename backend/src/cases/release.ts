import { startAction } from "../actions/send.ts";
import { judgeRelease, type ReleaseJudgement, type TheftJudgement } from "../ai/judge.ts";
import { writeToCaller } from "../ai/write.ts";
import type { AskInfo, Freeze, FullAccount } from "../city/types.ts";
import { correctionsFor } from "../corrections/store.ts";
import { pool } from "../db/pool.ts";
import { accountFacts } from "../facts/account-facts.ts";
import { recordStep } from "../records/steps.ts";
import { isBeingRead, neededEvidence, rulesInForce, type RuleInForce } from "../rules/choose.ts";
import { libraryOfRun } from "../rules/library.ts";
import { cityDay } from "../runs/clock.ts";
import type { RunContext } from "../runs/context.ts";
import { wasAsked } from "./callers.ts";
import { actionsOf, answersOf, HOLDS_MONEY, isAnswerComing, isWaiting, type CaseFile } from "./case-file.ts";
import { closeCase, closingMinutes, type Outcome } from "./close.ts";
import { recordUses } from "./corrections.ts";
import { failsIdentity } from "./identity.ts";
import { advanceAt } from "./wake.ts";

/** This many of the newest payments show whether a caller really knows the account. */
const RECENT_TRANSFERS = 15;

/** Someone wants frozen money back. Releases it only if the caller may ask, and the records support the story. */
export async function advanceRelease(run: RunContext, file: CaseFile): Promise<void> {
  const message = file.messages[0]!;
  if (actionsOf(file, "RELEASE_FREEZE").some(isWaiting)) return wait(run, file);

  const account = await findFrozenAccount(run, file);
  if (!account) {
    return finish(run, file, "REJECTED", "The caller's accounts have no fraud freeze that we could lift.", ["We found no fraud freeze on your account.", "If a payment or card doesn't work, your bank can check other reasons."], []);
  }
  await pool.query("UPDATE cases SET account_id = $2, owners = $3 WHERE id = $1", [file.id, account.account_id, { [account.account_id]: account.owner }]);
  const owns = account.customer_id === message.customer.id;
  const lifted = actionsOf(file, "RELEASE_FREEZE").filter((action) => action.result?.status === "ACCEPTED");
  const freezes = account.freezes.filter((freeze) => HOLDS_MONEY.includes(freeze.status));
  if (lifted.length > 0 && freezes.length === 0) {
    const amount = lifted.length === 1 ? "The frozen money" : "All frozen amounts";
    const reason = (file.judgement as ReleaseJudgement | null)?.reason ?? "The records support the caller's explanation.";
    return finish(run, file, "RELEASED", reason, [owns ? `${amount} in your account is free again. You can use it now.` : `${amount} in the account you wrote about is free again. Its owner can use it now.`, "We are sorry for the trouble."], [account.account_id]);
  }
  if (freezes.length === 0) return finish(run, file, "REJECTED", "The account has no freeze any more.", ["There is no fraud freeze on the account now."], [account.account_id]);

  if (!owns) return checkStranger(run, file, account, freezes);

  if (await askAndWait(run, file, ["SOURCE_OF_MONEY"], "The bank's rule needs an explanation of where the money came from, and we compare it with the records.")) return;
  await decide(run, file, account, freezes, true);
}

/** The freeze can be on any account of the caller, or on one they name. */
async function findFrozenAccount(run: RunContext, file: CaseFile): Promise<FullAccount | undefined> {
  const message = file.messages[0]!;
  const touched = actionsOf(file, "RELEASE_FREEZE").length > 0;
  const ids = [...new Set([...(message.understanding.account ? [message.understanding.account] : []), ...message.customer.accounts])];
  const accounts = (await Promise.all(ids.map((id) => run.city.account(id).catch(() => undefined)))).filter((account) => account?.view === "FULL");
  return accounts.find((account) => account.freezes.some((freeze) => touched || HOLDS_MONEY.includes(freeze.status))) ?? (touched ? accounts[0] : undefined);
}

/**
 * The caller doesn't own the account. They need the code from its registered phone and must know what happened on it (City Notice 2).
 */
async function checkStranger(run: RunContext, file: CaseFile, account: FullAccount, freezes: Freeze[]): Promise<void> {
  const codes = actionsOf(file, "SEND_CODE");
  if (codes.length === 0) {
    await startAction(run, file, { type: "SEND_CODE", account_id: account.account_id }, { title: `Sent a one-time code to the phone registered on ${account.account_id}`, reason: "The caller doesn't own this account, so we need a full identity check.", documents: ["CN-02"] });
  }
  if (codes.some(isWaiting)) return wait(run, file);
  if (await askAndWait(run, file, ["ONE_TIME_CODE", "RECENT_ACTIVITY", "SOURCE_OF_MONEY"], "A full identity check needs the code and knowledge of the account.")) return;

  const failure = failsIdentity({
    sentCode: codes.at(-1)?.result?.code,
    codeAnswer: file.evidence.find((item) => item.info === "ONE_TIME_CODE")?.text,
    describedActivity: file.evidence.some((item) => item.info === "RECENT_ACTIVITY"),
    simChanged: account.sim_changed,
    now: run.clock.now(),
  });
  await (failure ? refuseStranger(run, file, account, failure) : decide(run, file, account, freezes, false));
}

async function refuseStranger(run: RunContext, file: CaseFile, account: FullAccount, why: string): Promise<void> {
  await finish(run, file, "RELEASE_REFUSED", `The caller doesn't own the account and did not pass the identity check. ${why}`, ["We could not complete the identity check, so we can't talk about this account or change anything.", "The owner of the account can write to us from their own app, or visit a branch with an identity card."], [account.account_id], ["CN-02"]);
}

async function decide(run: RunContext, file: CaseFile, account: FullAccount, freezes: Freeze[], owns: boolean): Promise<void> {
  const library = await libraryOfRun(run.runId);
  // The bank replaced a document a moment ago. We decide when the AI has read the new one: every open case is looked at again then.
  if (isBeingRead(library.beingRead, account.bank) && run.clock.minutesLeft() > closingMinutes(run)) return wait(run, file);
  const release = rulesInForce(library.documents, account.bank, "RELEASE", cityDay(run.clock.now()), library.withdrawn)[0];
  const transfers = (await run.city.accountTransfers(account.account_id)).toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const amounts = new Set(freezes.map((freeze) => freeze.amount));
  const sameAmount = transfers.filter((transfer) => transfer.dir === "IN" && amounts.has(transfer.amount));
  const { stolen_money_that_came: frozenPayments, ...facts } = accountFacts({
    account,
    transfers,
    arrivals: sameAmount.slice(0, 1).map(({ ref, at, amount }) => ({ ref, at, amount })),
    now: run.clock.now(),
    library: library.documents,
  });
  const corrections = await correctionsFor(file.id, [...new Set([account.bank, ...file.messages.map((message) => message.bank)])], ["RELEASE", "ACCOUNT"]);
  const judgement = await judgeRelease(
    {
      message: file.messages.map((message) => message.text).join("\n---\n"),
      caller_owns_the_account: owns,
      answers: answersOf(file).filter((answer) => answer.asked !== "ONE_TIME_CODE"),
      frozen: freezes.map(({ amount, basis }) => ({ amount, basis })),
      bank_rule: release?.rule.condition ?? "No rule found",
      account: facts,
      frozen_payment: frozenPayments[0] ?? null,
      payments_with_the_frozen_amount: sameAmount.slice(0, 8),
      recent_transfers: owns ? null : transfers.slice(0, RECENT_TRANSFERS),
      why_it_was_frozen: await ourReason(run.runId, freezes),
      officer_corrections: corrections,
    },
    { runId: run.runId, caseId: file.id },
  );
  await recordStep({
    runId: run.runId,
    caseId: file.id,
    cityTime: run.clock.now().toISOString(),
    kind: "DECISION",
    title: judgement.decision === "RELEASE" ? "Decided to lift the freeze" : "Decided to keep the freeze",
    reason: judgement.reason,
    documents: release ? [release.documentId] : [],
    evidence: [account.account_id, ...file.evidence.map((item) => item.evidence_id)],
    unsure: judgement.unsure,
    data: judgement,
  });
  await recordUses(run, file, corrections, judgement.used_corrections);
  await pool.query("UPDATE cases SET judgement = $2 WHERE id = $1", [file.id, judgement]);

  if (!owns && judgement.knows_recent_activity !== true) return refuseStranger(run, file, account, "What the caller said about the account doesn't fit its records.");
  const rejected = actionsOf(file, "RELEASE_FREEZE").filter((action) => action.result?.status === "REJECTED");
  if (judgement.decision === "KEEP" || judgement.confidence === "UNSURE" || !release || rejected.length > 1) {
    const refusal = ["We checked your explanation with the bank records.", "We can't lift the freeze now, because the records don't confirm it yet.", "You can bring papers that show where the money came from to your bank."];
    return finish(run, file, "RELEASE_REFUSED", judgement.reason, refusal, [account.account_id], release ? [release.documentId] : [], judgement.unsure);
  }
  const frozenPayment = transfers.find((transfer) => transfer.dir === "IN" && transfer.ref === judgement.frozen_payment)?.ref ?? sameAmount[0]?.ref;
  for (const freeze of freezes) {
    const evidence = releaseEvidence(file, release, account.account_id, frozenPayment, rejected.length > 0);
    await startAction(run, file, { type: "RELEASE_FREEZE", freeze_id: freeze.freeze_id, reason: judgement.reason, evidence }, { title: `Asked ${account.bank} to lift freeze ${freeze.freeze_id} of ${freeze.amount} Tk`, reason: judgement.reason, documents: [release.documentId], evidence });
  }
  await wait(run, file);
}

function releaseEvidence(file: CaseFile, { rule }: RuleInForce, accountId: string, payment: string | undefined, sendAll: boolean): string[] {
  const statement = file.evidence.find((item) => item.info === "SOURCE_OF_MONEY")?.evidence_id;
  const ids = { TRACE: payment, ACCOUNT_CHECK: accountId, CALLER_STATEMENT: statement, POLICE_REPORT: undefined, APPROVAL: undefined };
  const needed = sendAll ? (["TRACE", "ACCOUNT_CHECK", "CALLER_STATEMENT"] as const) : neededEvidence(rule, 0);
  return needed.map((kind) => ids[kind]).filter((id) => id !== undefined);
}

/** If we froze the money ourselves: what we thought then. */
async function ourReason(runId: number, freezes: Freeze[]): Promise<string | null> {
  const { rows } = await pool.query<{ account_id: string; judgement: TheftJudgement | null }>(
    "SELECT f.account_id, c.judgement FROM freezes f JOIN cases c ON c.id = f.case_id WHERE f.run_id = $1 AND f.freeze_id = ANY($2) AND c.kind = 'THEFT'",
    [runId, freezes.map((freeze) => freeze.freeze_id)],
  );
  const row = rows[0];
  return row?.judgement?.accounts.find((account) => account.account === row.account_id)?.reason ?? null;
}

async function askAndWait(run: RunContext, file: CaseFile, questions: AskInfo[], reason: string): Promise<boolean> {
  for (const info of questions.filter((item) => !wasAsked(file, item))) {
    await startAction(run, file, { type: "ASK_CALLER", info, message_id: file.messages[0]!.message_id }, { title: `Asked the caller for ${info.toLowerCase().replaceAll("_", " ")}`, reason });
  }
  if (!questions.some((info) => isAnswerComing(file, info)) || isLastMinute(run)) return false;
  await wait(run, file);
  return true;
}

function isLastMinute(run: RunContext): boolean {
  return run.clock.minutesLeft() <= closingMinutes(run);
}

async function wait(run: RunContext, file: CaseFile): Promise<void> {
  const last = new Date(run.clock.endsAt.getTime() - closingMinutes(run) * 60_000);
  if (run.clock.now() < last) await advanceAt(run.runId, file.id, run.clock.toRealTime(last));
}

async function finish(run: RunContext, file: CaseFile, outcome: Outcome, reason: string, callerFacts: string[], evidence: string[], documents: string[] = [], unsure: string[] = []): Promise<void> {
  const first = file.messages[0]!;
  await closeCase(run, file, {
    outcome,
    messageToCaller: await writeToCaller({ language: first.understanding.language, message: first.text, facts: callerFacts }, { runId: run.runId, caseId: file.id }),
    bankFacts: { account: evidence[0], answers: answersOf(file).filter((answer) => answer.asked !== "ONE_TIME_CODE"), decision: file.judgement },
    evidence: [...evidence, ...file.evidence.map((item) => item.evidence_id)],
    reason,
    documents,
    unsure,
  });
}
