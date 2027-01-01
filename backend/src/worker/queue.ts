import { pool, type Db } from "../db/pool.ts";

export interface Job {
  id: number;
  run_id: number;
  lane: string;
  kind: string;
  payload: Record<string, unknown>;
  attempts: number;
}

export interface NewJob {
  runId: number;
  lane: string;
  kind: string;
  payload?: Record<string, unknown>;
  /** A lower number runs first. */
  priority?: number;
  runAt?: Date;
}

export async function addJob(db: Db, job: NewJob): Promise<void> {
  await db.query(
    `INSERT INTO jobs (run_id, lane, kind, payload, priority, run_at)
     VALUES ($1, $2, $3, $4, $5, coalesce($6, now()))`,
    [job.runId, job.lane, job.kind, job.payload ?? {}, job.priority ?? 100, job.runAt ?? null],
  );
}

/** Takes the next job whose lane is free. Only one worker loop calls this, so lanes can't be taken twice. */
export async function takeJob(): Promise<Job | undefined> {
  const { rows } = await pool.query<Job>(
    `UPDATE jobs SET status = 'RUNNING', attempts = attempts + 1
     WHERE id = (
       SELECT id FROM jobs waiting
       WHERE status = 'READY' AND run_at <= now()
         AND NOT EXISTS (SELECT 1 FROM jobs busy WHERE busy.lane = waiting.lane AND busy.status = 'RUNNING')
       ORDER BY priority, run_at, id
       LIMIT 1
     )
     RETURNING id, run_id, lane, kind, payload, attempts`,
  );
  return rows[0];
}

export async function finishJob(id: number): Promise<void> {
  await pool.query("UPDATE jobs SET status = 'DONE', ended_at = now() WHERE id = $1", [id]);
}

export async function retryJob(id: number, error: string, delayMs: number): Promise<void> {
  await pool.query(
    `UPDATE jobs SET status = 'READY', last_error = $2, run_at = now() + $3 * interval '1 millisecond' WHERE id = $1`,
    [id, error, delayMs],
  );
}

export async function failJob(id: number, error: string): Promise<void> {
  await pool.query("UPDATE jobs SET status = 'FAILED', last_error = $2, ended_at = now() WHERE id = $1", [id, error]);
}

/** After a restart nothing is running, so jobs marked RUNNING were cut off and must run again. */
export async function takeBackCutOffJobs(): Promise<number> {
  const { rowCount } = await pool.query("UPDATE jobs SET status = 'READY' WHERE status = 'RUNNING'");
  return rowCount ?? 0;
}
