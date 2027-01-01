import { CityRun } from "../city/client.ts";
import { pool } from "../db/pool.ts";
import { CityClock } from "./clock.ts";

/** What every piece of work in a run needs. */
export interface RunContext {
  runId: number;
  city: CityRun;
  clock: CityClock;
}

const clocks = new Map<number, Promise<CityClock>>();

export async function runContext(runId: number): Promise<RunContext> {
  const { rows } = await pool.query<{ city_run_id: string; seconds_per_minute: number | null }>(
    "SELECT city_run_id, seconds_per_minute FROM runs WHERE id = $1",
    [runId],
  );
  const run = rows[0];
  if (!run) throw new Error(`Run ${runId} is missing`);
  if (run.seconds_per_minute === null) throw new Error(`Run ${runId} has not started yet`);
  const city = new CityRun(run.city_run_id);
  const clock = clocks.get(runId) ?? CityClock.read(city, run.seconds_per_minute);
  clocks.set(runId, clock);
  clock.catch(() => clocks.delete(runId));
  return { runId, city, clock: await clock };
}

export async function markRunEnded(runId: number): Promise<void> {
  clocks.delete(runId);
  await pool.query("UPDATE runs SET status = 'ENDED' WHERE id = $1", [runId]);
}
