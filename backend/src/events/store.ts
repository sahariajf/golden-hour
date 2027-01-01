import type pg from "pg";
import { config } from "../config.ts";
import type { CityEvent } from "../city/types.ts";
import { inTransaction } from "../db/pool.ts";
import { addJob } from "../worker/queue.ts";

/**
 * Saves an event and its job in one transaction, so a crash can't keep one and lose the other.
 * Returns false if we already had the event.
 */
export async function saveEvent(event: CityEvent): Promise<boolean> {
  return inTransaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`${config.CITY_URL} ${event.run_id}`]);
    const runId = await findOrCreateRun(db, event);
    const { rowCount } = await db.query(
      `INSERT INTO events (run_id, n, kind, city_time, payload) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [runId, event.n, event.kind, event.at, event],
    );
    if (!rowCount) return false;
    if (event.kind === "BANK_JOINED") {
      await db.query("INSERT INTO run_banks (run_id, bank, token) VALUES ($1, $2, $3)", [runId, event.bank, event.token]);
    }
    await addJob(db, { runId, lane: laneOf(runId, event), kind: event.kind, payload: { n: event.n }, priority: priorityOf(event) });
    return true;
  });
}

/** A new token under a run id we already know means a new Test Runner that started again from R-1. */
async function findOrCreateRun(db: pg.PoolClient, event: CityEvent): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    "SELECT id FROM runs WHERE city_url = $1 AND city_run_id = $2 ORDER BY id DESC LIMIT 1",
    [config.CITY_URL, event.run_id],
  );
  const latest = rows[0]?.id;
  if (latest !== undefined && !(event.kind === "BANK_JOINED" && (await hasOtherToken(db, latest, event.bank, event.token)))) {
    return latest;
  }
  const created = await db.query<{ id: number }>(
    "INSERT INTO runs (city_url, city_run_id) VALUES ($1, $2) RETURNING id",
    [config.CITY_URL, event.run_id],
  );
  return created.rows[0]!.id;
}

async function hasOtherToken(db: pg.PoolClient, runId: number, bank: string, token: string): Promise<boolean> {
  const { rows } = await db.query("SELECT token FROM run_banks WHERE run_id = $1 AND bank = $2", [runId, bank]);
  return rows.length > 0 && rows[0].token !== token;
}

/** Events are handled side by side. What they change in a case goes through the lane of that case. */
function laneOf(runId: number, event: CityEvent): string {
  if (event.kind === "MESSAGE") return `run-${runId}-message-${event.id}`;
  if (event.kind === "BANK_JOINED") return `run-${runId}-bank-${event.bank}`;
  if (event.kind === "RUN_STARTED" || event.kind === "RUN_ENDED") return `run-${runId}`;
  return `run-${runId}-event-${event.n}`;
}

function priorityOf(event: CityEvent): number {
  return event.kind === "MESSAGE" ? 50 : 10;
}
