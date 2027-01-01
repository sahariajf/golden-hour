import { pool, type Db } from "../db/pool.ts";
import { addJob } from "../worker/queue.ts";

export const caseLane = (caseId: number): string => `case-${caseId}`;

/** Looks at a case again, now. */
export async function advanceSoon(runId: number, caseId: number, db: Db = pool): Promise<void> {
  await addJob(db, { runId, lane: caseLane(caseId), kind: "ADVANCE", payload: { caseId }, priority: 20 });
}

/** Is something new waiting for this case right now, such as evidence or the answer of a bank? */
export async function hasNews(caseId: number): Promise<boolean> {
  const { rows } = await pool.query("SELECT 1 FROM jobs WHERE lane = $1 AND kind <> 'ADVANCE' AND status = 'READY' AND run_at <= now() LIMIT 1", [caseLane(caseId)]);
  return rows.length > 0;
}

/** Looks at a case again at a later time. Each case has only one such alarm. */
export async function advanceAt(runId: number, caseId: number, runAt: Date): Promise<void> {
  await pool.query("DELETE FROM jobs WHERE lane = $1 AND kind = 'ADVANCE' AND status = 'READY' AND run_at > now()", [caseLane(caseId)]);
  await addJob(pool, { runId, lane: caseLane(caseId), kind: "ADVANCE", payload: { caseId }, priority: 20, runAt });
}
