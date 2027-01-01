import { pool, type Db } from "../db/pool.ts";
import { addJob } from "../worker/queue.ts";

const LANE_OF_A_CASE = "case-";

export const caseLane = (caseId: number): string => `${LANE_OF_A_CASE}${caseId}`;

/** Looks at a case again, now. */
export async function advanceSoon(runId: number, caseId: number, db: Db = pool): Promise<void> {
  await addJob(db, { runId, lane: caseLane(caseId), kind: "ADVANCE", payload: { caseId }, priority: 20 });
}

/** Is something new waiting for this case right now, such as evidence or the answer of a bank? */
export async function hasNews(caseId: number): Promise<boolean> {
  const { rows } = await pool.query("SELECT 1 FROM jobs WHERE lane = $1 AND kind <> 'ADVANCE' AND status = 'READY' AND run_at <= now() LIMIT 1", [caseLane(caseId)]);
  return rows.length > 0;
}

/**
 * Work on a case can fail for good, and then nothing would look at that case again: it would stay open until the run ends.
 * Gives every open case of a running run that nothing waits for a new look. Returns how many there were.
 */
export async function wakeForgottenCases(): Promise<number> {
  const { rows } = await pool.query<{ id: number; run_id: number }>(
    `SELECT c.id, c.run_id FROM cases c JOIN runs r ON r.id = c.run_id
     WHERE c.closed_at IS NULL AND r.status = 'RUNNING' AND c.opened_at < now() - interval '10 seconds'
       AND NOT EXISTS (SELECT 1 FROM jobs j WHERE j.lane = $1::text || c.id AND j.status IN ('READY', 'RUNNING'))`,
    [LANE_OF_A_CASE],
  );
  for (const forgotten of rows) await advanceSoon(forgotten.run_id, forgotten.id);
  return rows.length;
}

/** Looks at a case again at a later time. Each case has only one such alarm. */
export async function advanceAt(runId: number, caseId: number, runAt: Date): Promise<void> {
  await pool.query("DELETE FROM jobs WHERE lane = $1 AND kind = 'ADVANCE' AND status = 'READY' AND run_at > now()", [caseLane(caseId)]);
  await addJob(pool, { runId, lane: caseLane(caseId), kind: "ADVANCE", payload: { caseId }, priority: 20, runAt });
}
