import { writeToCaller } from "../ai/write.ts";
import type { Understanding } from "../ai/understand.ts";
import { CityError } from "../city/client.ts";
import { pool } from "../db/pool.ts";
import { recordStep } from "../records/steps.ts";
import type { RunContext } from "../runs/context.ts";
import { loadCase, type MessageRow } from "./case-file.ts";
import { closeCase } from "./close.ts";
import { advanceSoon } from "./wake.ts";

/**
 * Puts a message into a case: an open case about the same theft, or a new one.
 * Runs one message at a time, so two messages about one theft can't open two cases.
 */
export async function assignMessage(run: RunContext, messageId: string): Promise<void> {
  const { rows } = await pool.query<MessageRow & { case_id: number | null }>("SELECT * FROM messages WHERE run_id = $1 AND message_id = $2", [run.runId, messageId]);
  const message = rows[0];
  if (!message) throw new Error(`Message ${messageId} is missing`);
  if (message.case_id) return advanceSoon(run.runId, message.case_id);

  const { understanding } = message;
  const same = understanding.kind === "THEFT" ? await findSameTheft(run.runId, understanding) : undefined;
  if (same && !same.closed_at) return joinCase(run, message, same);

  const caseId = await openCase(run, message);
  if (same) return closeAsDuplicate(run, message, caseId, same);
  await advanceSoon(run.runId, caseId);
}

interface KnownCase {
  id: number;
  city_case_id: string;
  closed_at: Date | null;
}

async function findSameTheft(runId: number, understanding: Understanding): Promise<KnownCase | undefined> {
  const { rows } = await pool.query<KnownCase>(
    `SELECT id, city_case_id, closed_at FROM cases
     WHERE run_id = $1 AND kind = 'THEFT' AND (theft_refs && $2 OR (closed_at IS NULL AND city_case_id = $3))
     ORDER BY closed_at NULLS FIRST, id LIMIT 1`,
    [runId, understanding.transfer_refs, understanding.transfer_refs.length ? null : understanding.same_case],
  );
  return rows[0];
}

async function joinCase(run: RunContext, message: MessageRow, known: KnownCase): Promise<void> {
  try {
    await run.city.addMessage(known.city_case_id, message.message_id);
  } catch (error) {
    if (!(error instanceof CityError && error.code === "MESSAGE_IN_CASE")) throw error;
  }
  await putInCase(run, message, known.id);
  await recordMessage(run, message, known.id, "Another message about the same theft");
  await advanceSoon(run.runId, known.id);
}

async function openCase(run: RunContext, message: MessageRow): Promise<number> {
  const { understanding } = message;
  const kind = understanding.kind === "THEFT" || understanding.kind === "RELEASE" ? understanding.kind : "OTHER";
  const cityCaseId = await openInCity(run, message.message_id);
  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO cases (run_id, city_case_id, kind, title, summary, theft_refs) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (run_id, city_case_id) DO UPDATE SET title = excluded.title RETURNING id`,
    [run.runId, cityCaseId, kind, understanding.title, understanding.summary, kind === "THEFT" ? understanding.transfer_refs : []],
  );
  const caseId = rows[0]!.id;
  await putInCase(run, message, caseId);
  await recordMessage(run, message, caseId, "A customer wrote");
  return caseId;
}

async function putInCase(run: RunContext, message: MessageRow, caseId: number): Promise<void> {
  await pool.query("UPDATE messages SET case_id = $3 WHERE run_id = $1 AND message_id = $2", [run.runId, message.message_id, caseId]);
  // What we spent on reading the message belongs to its case.
  await pool.query("UPDATE llm_calls SET case_id = $3 WHERE run_id = $1 AND message_id = $2 AND case_id IS NULL", [run.runId, message.message_id, caseId]);
}

/** If we stopped after opening the case and before saving it, the city tells us its id. */
async function openInCity(run: RunContext, messageId: string): Promise<string> {
  try {
    return await run.city.openCase([messageId]);
  } catch (error) {
    if (error instanceof CityError && error.code === "MESSAGE_IN_CASE" && error.caseId) return error.caseId;
    throw error;
  }
}

async function recordMessage(run: RunContext, message: MessageRow, caseId: number, title: string): Promise<void> {
  const { understanding } = message;
  await recordStep({
    runId: run.runId,
    caseId,
    messageId: message.message_id,
    cityTime: run.clock.now().toISOString(),
    kind: "EVENT",
    title,
    result: understanding.summary,
    evidence: understanding.transfer_refs,
    unsure: understanding.contradictions,
    data: { kind: understanding.kind, suspicious_orders: understanding.suspicious_orders },
  });
}

async function closeAsDuplicate(run: RunContext, message: MessageRow, caseId: number, first: KnownCase): Promise<void> {
  const facts = ["We had already received a report about this payment and have finished looking into it.", "Nothing more is needed from you now."];
  await closeCase(run, await loadCase(caseId), {
    outcome: "DUPLICATE",
    messageToCaller: await writeToCaller({ language: message.understanding.language, message: message.text, facts }, { runId: run.runId, caseId }),
    bankFacts: { result: `The same theft was handled in case ${first.city_case_id}` },
    evidence: message.understanding.transfer_refs,
    reason: `Case ${first.city_case_id} already covers this theft.`,
  });
}
