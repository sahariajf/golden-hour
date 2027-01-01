import { readFiles } from "../ai/understand.ts";
import { actionsOf, loadCase, type ActionRow, type CaseFile } from "../cases/case-file.ts";
import { advanceSoon, caseLane } from "../cases/wake.ts";
import type { ActionResult, AskInfo, CityFile } from "../city/types.ts";
import { pool } from "../db/pool.ts";
import { recordStep } from "../records/steps.ts";
import { libraryOfRun } from "../rules/library.ts";
import type { RunContext } from "../runs/context.ts";
import { addJob } from "../worker/queue.ts";
import { BANK_UNAVAILABLE } from "./bank-down.ts";
import { checkLater, sendAction, startAction } from "./send.ts";

/** An ACTION_RESULT event arrived. It waits in the lane of its case, so that it can't change a case while we decide about it. */
export async function receiveResult(run: RunContext, cityActionId: string, result: ActionResult): Promise<void> {
  const action = (await findByCityId(run.runId, cityActionId)) ?? (await findUnanswered(run, cityActionId));
  await addJob(pool, { runId: run.runId, lane: caseLane(action.case_id), kind: "APPLY_RESULT", payload: { actionId: action.id, result }, priority: 10 });
}

export async function applyResult(run: RunContext, actionId: number, result: ActionResult): Promise<void> {
  const { rows } = await pool.query<ActionRow>("SELECT * FROM actions WHERE id = $1", [actionId]);
  if (rows[0] && rows[0].status !== "FINISHED") await finishAction(run, rows[0], result);
}

async function findByCityId(runId: number, cityActionId: string): Promise<ActionRow | undefined> {
  const { rows } = await pool.query<ActionRow>("SELECT * FROM actions WHERE run_id = $1 AND city_action_id = $2", [runId, cityActionId]);
  return rows[0];
}

/** The bank never confirmed this action, but it worked: now its result is here. */
async function findUnanswered(run: RunContext, cityActionId: string): Promise<ActionRow> {
  const action = await run.city.action(cityActionId);
  const { rows } = await pool.query<ActionRow>(
    `UPDATE actions SET city_action_id = $4 WHERE id = (
       SELECT a.id FROM actions a JOIN cases c ON c.id = a.case_id
       WHERE a.run_id = $1 AND c.city_case_id = $2 AND a.type = $3 AND a.status IN ('UNKNOWN', 'SENDING') AND a.city_action_id IS NULL
       ORDER BY a.id LIMIT 1)
     RETURNING *`,
    [run.runId, action.case_id, action.type, cityActionId],
  );
  if (!rows[0]) throw new Error(`We don't know action ${cityActionId} yet`);
  return rows[0];
}

/** Saves what changed first. Only then the action counts as finished, so a crash in between can't lose a freeze. */
export async function finishAction(run: RunContext, action: ActionRow, result: ActionResult): Promise<void> {
  const { request } = action;
  if (request.type === "ASK_CALLER" && result.status === "AVAILABLE") {
    await saveEvidence(run, action.case_id, { messageId: request.message_id, info: request.info, evidenceId: result.evidence_id!, text: result.text ?? "", files: result.attachments ?? [] });
  } else {
    if (request.type === "REQUEST_FREEZE" && result.status === "ACCEPTED") await saveFreeze(run, action, result);
    if (request.type === "CONFIRM_FREEZE" && result.status === "ACCEPTED") {
      await pool.query("UPDATE freezes SET kind = 'PERMANENT', status = 'ACTIVE', basis = $3, ends_at = NULL WHERE run_id = $1 AND freeze_id = $2", [run.runId, request.freeze_id, request.basis]);
    }
    if (request.type === "RELEASE_FREEZE" && result.status === "ACCEPTED") {
      await pool.query("UPDATE freezes SET status = 'RELEASED' WHERE run_id = $1 AND freeze_id = $2", [run.runId, request.freeze_id]);
    }
    await recordStep({
      runId: run.runId,
      caseId: action.case_id,
      cityTime: run.clock.now().toISOString(),
      kind: "RESULT",
      title: describeResult(action, result),
      // A one-time code must not appear in records.
      data: { action: action.id, result: { ...result, code: undefined } },
    });
  }
  await pool.query("UPDATE actions SET status = 'FINISHED', result = $2 WHERE id = $1", [action.id, result]);
  if (request.type === "LIST_REQUESTS") await settleUnknownFreezes(run, await loadCase(action.case_id), result);
  await advanceSoon(run.runId, action.case_id);
}

function describeResult({ request }: ActionRow, result: ActionResult): string {
  const no = result.reason ? `: ${result.reason}` : "";
  switch (request.type) {
    case "REQUEST_FREEZE":
      return result.status === "ACCEPTED"
        ? `The bank ${result.renewed ? "renewed the" : `accepted a ${result.kind?.toLowerCase()}`} freeze of ${request.amount} Tk on ${request.account_id}`
        : `The bank rejected the freeze of ${request.amount} Tk on ${request.account_id}${no}`;
    case "CONFIRM_FREEZE":
      return result.status === "ACCEPTED" ? `Freeze ${request.freeze_id} is permanent` : `The bank did not confirm freeze ${request.freeze_id}${no}`;
    case "RELEASE_FREEZE":
      return result.status === "ACCEPTED" ? `Freeze ${request.freeze_id} was lifted` : `The bank did not lift freeze ${request.freeze_id}${no}`;
    case "ESCALATE":
      return result.status === "APPROVED" ? `A manager approved ${request.amount} Tk for ${request.account_id}` : `A manager did not approve ${request.amount} Tk${no}`;
    case "ASK_CALLER":
      return result.status === "LATER" ? `The caller will send ${words(request.info)} later` : `The caller doesn't have ${words(request.info)}`;
    case "WATCH_ACCOUNT":
      return `Watching ${request.account_id} until ${result.ends_at?.slice(11, 16)}`;
    case "SEND_CODE":
      return `A one-time code was sent to the phone registered on ${request.account_id}`;
    case "LIST_REQUESTS":
      return `The banks have ${result.requests?.length ?? 0} freeze requests of this case`;
  }
}

export const words = (info: string): string => info.toLowerCase().replaceAll("_", " ");

interface NewEvidence {
  messageId: string;
  info: AskInfo;
  evidenceId: string;
  text: string;
  files: CityFile[];
}

export async function saveEvidence(run: RunContext, caseId: number, evidence: NewEvidence): Promise<void> {
  const files = await Promise.all(evidence.files.map(async (item) => ({ id: item.id, name: item.name, content: await run.city.file(item.url) })));
  const readings = await readFiles(files, { runId: run.runId, caseId });
  const { rowCount } = await pool.query(
    `INSERT INTO evidence (run_id, evidence_id, case_id, message_id, info, text, files) VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT DO NOTHING`,
    [run.runId, evidence.evidenceId, caseId, evidence.messageId, evidence.info, evidence.text, JSON.stringify(readings)],
  );
  if (!rowCount) return;
  await recordStep({
    runId: run.runId,
    caseId,
    cityTime: run.clock.now().toISOString(),
    kind: "RESULT",
    title: `The caller answered: ${words(evidence.info)}`,
    result: [evidence.info === "ONE_TIME_CODE" ? "(code hidden)" : evidence.text, ...readings.map((reading) => `File: ${reading.summary}`)].filter(Boolean).join("\n"),
    evidence: [evidence.evidenceId, ...readings.map((reading) => reading.file_id)],
  });
}

async function saveFreeze(run: RunContext, action: ActionRow, result: ActionResult): Promise<void> {
  if (action.request.type !== "REQUEST_FREEZE") return;
  const { account_id, amount, basis } = action.request;
  const { documents } = await libraryOfRun(run.runId);
  const rule = documents.flatMap((document) => document.reading.rules).find((item) => item.cite === basis && item.freeze_kind === "TEMPORARY");
  const startedAt = action.ready_at ?? run.clock.now();
  const minutes = result.kind === "TEMPORARY" && rule?.duration_minutes ? await realMinutes(basis, rule.duration_minutes) : null;
  const endsAt = minutes ? new Date(startedAt.getTime() + minutes * 60_000) : null;
  const bank = (await run.city.account(account_id)).bank;
  await pool.query(
    `INSERT INTO freezes (run_id, freeze_id, case_id, account_id, bank, amount, kind, status, basis, ends_at, started_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACTIVE', $8, $9, $10)
     ON CONFLICT (run_id, freeze_id) DO UPDATE SET status = 'ACTIVE', renewed_at = excluded.started_at, ends_at = excluded.ends_at, basis = excluded.basis`,
    [run.runId, result.freeze_id, action.case_id, account_id, bank, amount, result.kind, basis, endsAt, startedAt],
  );
}

/** The time in the document, unless a bank has ended such a freeze earlier. Then we believe the bank. */
async function realMinutes(basis: string, documented: number): Promise<number> {
  const { rows } = await pool.query<{ minutes: string }>("SELECT minutes FROM learned_freeze_times WHERE basis = $1", [basis]);
  return Math.min(documented, rows[0] ? Number(rows[0].minutes) : documented);
}

/** A temporary freeze ended by itself. How long it really lasted helps us with the next one. */
export async function learnFreezeTime(basis: string, from: Date, until: Date): Promise<void> {
  const minutes = (until.getTime() - from.getTime()) / 60_000;
  if (minutes < 1) return;
  await pool.query(
    "INSERT INTO learned_freeze_times (basis, minutes) VALUES ($1, $2) ON CONFLICT (basis) DO UPDATE SET minutes = least(learned_freeze_times.minutes, excluded.minutes), learned_at = now()",
    [basis, minutes.toFixed(2)],
  );
}

/** A bank didn't answer some time ago. Finds out what happened, and never just repeats a freeze. */
export async function checkAction(run: RunContext, actionId: number): Promise<void> {
  const { rows } = await pool.query<ActionRow>("SELECT * FROM actions WHERE id = $1", [actionId]);
  const action = rows[0];
  if (!action || action.status !== "UNKNOWN") return;
  const file = await loadCase(action.case_id);
  const { request } = action;
  if (request.type === "REQUEST_FREEZE") {
    await startAction(run, file, { type: "LIST_REQUESTS" }, { title: "Asked the banks which freeze requests they received", reason: "One bank did not answer. Repeating the request blindly could freeze the money twice or be refused." });
    return;
  }
  if (request.type === "CONFIRM_FREEZE" || request.type === "RELEASE_FREEZE") {
    const freeze = await run.city.freeze(request.freeze_id);
    const worked = request.type === "CONFIRM_FREEZE" ? freeze.kind === "PERMANENT" && freeze.status === "ACTIVE" : freeze.status === "RELEASED";
    const minutes = (Date.now() - action.created_at.getTime()) / 1000 / run.clock.secondsPerMinute;
    if (worked) await finishAction(run, action, { status: "ACCEPTED", freeze_id: freeze.freeze_id, kind: freeze.kind });
    else if (minutes < 4) await checkLater(run, action);
    else await giveUp(run, action);
    return;
  }
  // The others do no harm if they happen twice.
  await sendAction(run, file.city_case_id, action);
}

async function settleUnknownFreezes(run: RunContext, file: CaseFile, list: ActionResult): Promise<void> {
  const freezes = actionsOf(file, "REQUEST_FREEZE");
  for (const action of freezes.filter((item) => item.status === "UNKNOWN")) {
    const same = (item: { account_id: string; amount: number }) => item.account_id === action.request.account_id && item.amount === action.request.amount;
    const received = (list.requests ?? []).filter(same);
    const known = freezes.filter((item) => item.status !== "UNKNOWN" && item.status !== "FAILED" && same(item.request)).length;
    const mine = received[known];
    if (!mine) await giveUp(run, action);
    else if (mine.status === "PENDING") await checkLater(run, action, 2);
    else await finishAction(run, action, { status: mine.status, freeze_id: mine.freeze_id, kind: mine.kind, reason: mine.reason });
  }
}

async function giveUp(run: RunContext, action: ActionRow): Promise<void> {
  await pool.query("UPDATE actions SET status = 'FAILED', result = $2 WHERE id = $1", [action.id, { status: "REJECTED", reason: BANK_UNAVAILABLE }]);
  await recordStep({ runId: run.runId, caseId: action.case_id, cityTime: run.clock.now().toISOString(), kind: "RESULT", title: "The bank never received the request, so we can send it again", data: { action: action.id } });
  await advanceSoon(run.runId, action.case_id);
}
