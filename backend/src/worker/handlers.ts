import { applyResult, checkAction, learnFreezeTime, receiveResult, saveEvidence } from "../actions/results.ts";
import { assignMessage } from "../cases/assign.ts";
import { loadCase, type MessageRow } from "../cases/case-file.ts";
import { refuseOther } from "../cases/other.ts";
import { answerMessage } from "../cases/question.ts";
import { readMessage } from "../cases/read-message.ts";
import { advanceRelease } from "../cases/release.ts";
import { advanceTheft, confirmAfterClosing } from "../cases/theft.ts";
import { advanceSoon, caseLane } from "../cases/wake.ts";
import { CityError, CityRun } from "../city/client.ts";
import type { ActionResult, CityEvent, EventOf } from "../city/types.ts";
import { inTransaction, pool } from "../db/pool.ts";
import { saveDocument } from "../documents/store.ts";
import { recordStep } from "../records/steps.ts";
import { readChangedDocument } from "../rules/library.ts";
import { markRunEnded, runContext } from "../runs/context.ts";
import { addJob, type Job } from "./queue.ts";
import type { JobHandler } from "./worker.ts";

type EventHandler<K extends CityEvent["kind"]> = (event: EventOf<K>, runId: number, cityRunId: string, job: Job) => Promise<void>;

async function connectBank(event: EventOf<"BANK_JOINED">, runId: number, cityRunId: string): Promise<void> {
  await new CityRun(cityRunId).connectBank(event.bank, event.token);
  await pool.query("UPDATE run_banks SET connected_at = now() WHERE run_id = $1 AND bank = $2", [runId, event.bank]);
}

async function startRun(event: EventOf<"RUN_STARTED">, runId: number): Promise<void> {
  await pool.query("UPDATE runs SET status = 'RUNNING', starts_at = $2, ends_at = $3, seconds_per_minute = $4 WHERE id = $1 AND status <> 'ENDED'", [runId, event.starts_at, event.ends_at, event.seconds_per_minute]);
}

async function receiveMessage(event: EventOf<"MESSAGE">, runId: number): Promise<void> {
  const run = await runContext(runId);
  const message = { message_id: event.id, bank: event.bank, customer: event.customer, text: event.text, transfer_ref: event.transfer_ref, attachments: event.attachments };
  const { rows } = await pool.query<MessageRow>(
    `INSERT INTO messages (run_id, message_id, bank, customer, text, transfer_ref, attachments, city_time)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (run_id, message_id) DO UPDATE SET bank = excluded.bank RETURNING *`,
    [runId, event.id, event.bank, event.customer, event.text, event.transfer_ref, JSON.stringify(event.attachments), event.at],
  );
  const saved = rows[0]!;
  const understanding = saved.understanding ?? (await readMessage(run, message));
  await pool.query("UPDATE messages SET understanding = $3 WHERE run_id = $1 AND message_id = $2", [runId, event.id, understanding]);
  if (understanding.kind === "QUESTION" || understanding.kind === "NO_ACTION") {
    const reply = saved.reply ?? (await answerMessage(run, { ...saved, understanding }));
    await pool.query("UPDATE messages SET reply = $3 WHERE run_id = $1 AND message_id = $2", [runId, event.id, reply]);
    await run.city.reply(event.id, reply);
    return;
  }
  await addJob(pool, { runId, lane: `run-${runId}-assign`, kind: "ASSIGN", payload: { messageId: event.id }, priority: 15 });
}

async function receiveUpdate(event: EventOf<"CALLER_UPDATE">, runId: number): Promise<void> {
  const caseId = await caseOfMessage(runId, event.message_id);
  // It waits in the lane of its case, so that a case can't close while new evidence is being read.
  if (caseId) await addJob(pool, { runId, lane: caseLane(caseId), kind: "ADD_EVIDENCE", payload: { n: event.n, caseId }, priority: 10 });
}

async function addEvidence(event: EventOf<"CALLER_UPDATE">, runId: number, _cityRunId: string, job: Job): Promise<void> {
  const caseId = job.payload.caseId as number;
  await saveEvidence(await runContext(runId), caseId, { messageId: event.message_id, info: event.info as never, evidenceId: event.evidence_id, text: event.text, files: event.attachments });
  await advanceSoon(runId, caseId);
}

async function caseOfMessage(runId: number, messageId: string): Promise<number | null> {
  const { rows } = await pool.query<{ case_id: number | null }>("SELECT case_id FROM messages WHERE run_id = $1 AND message_id = $2", [runId, messageId]);
  return rows[0]?.case_id ?? null;
}

async function seeTransfer(event: EventOf<"TRANSFER_SEEN">, runId: number): Promise<void> {
  const { rows } = await pool.query<{ case_id: number }>("SELECT case_id FROM actions WHERE run_id = $1 AND city_action_id = $2", [runId, event.action_id]);
  const { transfer } = event;
  if (!rows[0]) return;
  await recordStep({ runId, caseId: rows[0].case_id, cityTime: event.at, kind: "EVENT", title: `${transfer.amount} Tk ${transfer.dir === "IN" ? "came into" : "left"} ${event.account_id}`, result: `${transfer.dir === "IN" ? "From" : "To"} ${transfer.other ?? transfer.other_bank}`, evidence: [transfer.ref], data: { seen_on: event.account_id } });
  await advanceSoon(runId, rows[0].case_id);
}

async function loseFreeze(event: EventOf<"FREEZE_LAPSED">, runId: number): Promise<void> {
  const { rows } = await pool.query<{ case_id: number; basis: string; started_at: Date | null; renewed_at: Date | null }>("UPDATE freezes SET status = 'LAPSED' WHERE run_id = $1 AND freeze_id = $2 RETURNING case_id, basis, started_at, renewed_at", [runId, event.freeze_id]);
  if (!rows[0]) return;
  const since = rows[0].renewed_at ?? rows[0].started_at;
  if (since) await learnFreezeTime(rows[0].basis, since, new Date(event.at));
  await recordStep({ runId, caseId: rows[0].case_id, cityTime: event.at, kind: "EVENT", title: `The temporary freeze of ${event.amount} Tk on ${event.account_id} ended`, reason: "Nobody confirmed it in time." });
  await advanceSoon(runId, rows[0].case_id);
}

async function changeRule(event: EventOf<"RULE_CHANGE">, runId: number, cityRunId: string): Promise<void> {
  const pdf = event.document.attachment ? await new CityRun(cityRunId).file(event.document.attachment.url) : null;
  // From here on the cases of this bank wait: its new document is saved, but not read yet (see isBeingRead).
  await saveDocument(pool, event.document, pdf, runId);
  // The old document is out at once, and its freezes must be confirmed again, also if reading the new one fails.
  // Only the first time: if this job runs again, a freeze that was confirmed meanwhile must not go back under review.
  await inTransaction(async (db) => {
    const { rowCount } = await db.query("INSERT INTO withdrawn_documents (run_id, document_id, withdrawn_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [runId, event.withdrawn, event.at]);
    if (rowCount) await db.query("UPDATE freezes SET status = 'UNDER_REVIEW' WHERE run_id = $1 AND freeze_id = ANY($2)", [runId, event.freezes_under_review]);
  });
  const reading = await readChangedDocument(event.document.id, runId);
  await recordStep({ runId, cityTime: event.at, kind: "EVENT", title: `${event.bank} replaced ${event.withdrawn} with ${event.document.id}`, result: reading.rules.map((rule) => `${rule.action}: ${rule.condition}`).join("\n"), documents: [event.withdrawn, event.document.id] });
  const { rows } = await pool.query<{ id: number }>(
    "SELECT id FROM cases c WHERE run_id = $1 AND (closed_at IS NULL OR EXISTS (SELECT 1 FROM freezes f WHERE f.case_id = c.id AND f.status = 'UNDER_REVIEW'))",
    [runId],
  );
  for (const open of rows) await advanceSoon(runId, open.id);
}

async function advance(job: Job): Promise<void> {
  const file = await loadCase(job.payload.caseId as number);
  if (file.closed_at && file.kind !== "THEFT") return;
  const run = await runContext(job.run_id);
  if (file.closed_at) return confirmAfterClosing(run, file);
  if (file.kind === "THEFT") await advanceTheft(run, file);
  else if (file.kind === "RELEASE") await advanceRelease(run, file);
  else await refuseOther(run, file);
}

function onEvent<K extends CityEvent["kind"]>(handle: EventHandler<K>): JobHandler {
  return async (job) => {
    const { rows } = await pool.query<{ payload: EventOf<K>; city_run_id: string }>("SELECT e.payload, r.city_run_id FROM events e JOIN runs r ON r.id = e.run_id WHERE e.run_id = $1 AND e.n = $2", [job.run_id, job.payload.n]);
    const row = rows[0];
    if (!row) throw new Error(`Event ${job.payload.n} of run ${job.run_id} is missing`);
    await handle(row.payload, job.run_id, row.city_run_id, job);
  };
}

/** Work for a run that is over, or that the city no longer knows, is dropped. */
function whileRunLasts(handle: JobHandler): JobHandler {
  return async (job) => {
    try {
      await handle(job);
    } catch (error) {
      if (!(error instanceof CityError) || (error.code !== "RUN_FINISHED" && error.code !== "RUN_NOT_FOUND")) throw error;
      await markRunEnded(job.run_id);
    }
  };
}

const all: Record<string, JobHandler> = {
  BANK_JOINED: onEvent(connectBank),
  RUN_STARTED: onEvent(startRun),
  RUN_ENDED: onEvent((_event, runId) => markRunEnded(runId)),
  MESSAGE: onEvent(receiveMessage),
  ACTION_RESULT: onEvent(async (event: EventOf<"ACTION_RESULT">, runId) => receiveResult(await runContext(runId), event.action_id, event.result)),
  CALLER_UPDATE: onEvent(receiveUpdate),
  ADD_EVIDENCE: onEvent(addEvidence),
  TRANSFER_SEEN: onEvent(seeTransfer),
  FREEZE_LAPSED: onEvent(loseFreeze),
  RULE_CHANGE: onEvent(changeRule),
  ASSIGN: async (job) => assignMessage(await runContext(job.run_id), job.payload.messageId as string),
  ADVANCE: advance,
  APPLY_RESULT: async (job) => applyResult(await runContext(job.run_id), job.payload.actionId as number, job.payload.result as ActionResult),
  CHECK_ACTION: async (job) => checkAction(await runContext(job.run_id), job.payload.actionId as number),
};

export const handlers = Object.fromEntries(Object.entries(all).map(([kind, handle]) => [kind, whileRunLasts(handle)]));
