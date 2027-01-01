import { CityRun } from "../city/client.ts";
import type { CityEvent, EventOf } from "../city/types.ts";
import { pool } from "../db/pool.ts";
import { saveDocument } from "../documents/store.ts";
import { recordStep } from "../records/steps.ts";
import { traceMoney } from "../trace/tracer.ts";
import type { Job } from "./queue.ts";
import type { JobHandler } from "./worker.ts";

interface RunContext {
  runId: number;
  city: CityRun;
}

type EventHandler<K extends CityEvent["kind"]> = (event: EventOf<K>, run: RunContext) => Promise<void>;

async function connectBank(event: EventOf<"BANK_JOINED">, { runId, city }: RunContext): Promise<void> {
  await city.connectBank(event.bank, event.token);
  await pool.query("UPDATE run_banks SET connected_at = now() WHERE run_id = $1 AND bank = $2", [runId, event.bank]);
}

async function startRun(event: EventOf<"RUN_STARTED">, { runId }: RunContext): Promise<void> {
  await pool.query(
    "UPDATE runs SET status = 'RUNNING', starts_at = $2, ends_at = $3, seconds_per_minute = $4 WHERE id = $1",
    [runId, event.starts_at, event.ends_at, event.seconds_per_minute],
  );
}

async function endRun(_event: EventOf<"RUN_ENDED">, { runId }: RunContext): Promise<void> {
  await pool.query("UPDATE runs SET status = 'ENDED' WHERE id = $1", [runId]);
}

async function receiveMessage(event: EventOf<"MESSAGE">, { runId, city }: RunContext): Promise<void> {
  await pool.query(
    `INSERT INTO messages (run_id, message_id, bank, customer, text, transfer_ref, attachments, city_time)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT DO NOTHING`,
    [runId, event.id, event.bank, event.customer, event.text, event.transfer_ref, JSON.stringify(event.attachments), event.at],
  );
  if (!event.transfer_ref) return;
  const trace = await traceMoney(city, [event.transfer_ref]);
  await recordStep({
    runId,
    messageId: event.id,
    cityTime: event.at,
    kind: "LOOK_UP",
    title: `Followed the money of ${event.transfer_ref}`,
    result: trace.accounts.map((account) => `${account.accountId}: ${account.remaining} Tk still there`).join(", "),
    evidence: trace.trail.map((step) => step.ref),
    data: trace,
  });
}

async function changeRule(event: EventOf<"RULE_CHANGE">, { runId, city }: RunContext): Promise<void> {
  const pdf = event.document.attachment ? await city.file(event.document.attachment.url) : null;
  await saveDocument(pool, event.document, pdf, runId);
  await pool.query(
    "INSERT INTO withdrawn_documents (run_id, document_id, withdrawn_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
    [runId, event.withdrawn, event.at],
  );
}

function onEvent<K extends CityEvent["kind"]>(handle: EventHandler<K>): JobHandler {
  return async (job: Job) => {
    const { rows } = await pool.query<{ payload: EventOf<K>; city_run_id: string }>(
      "SELECT e.payload, r.city_run_id FROM events e JOIN runs r ON r.id = e.run_id WHERE e.run_id = $1 AND e.n = $2",
      [job.run_id, job.payload.n],
    );
    const row = rows[0];
    if (!row) throw new Error(`Event ${job.payload.n} of run ${job.run_id} is missing`);
    await handle(row.payload, { runId: job.run_id, city: new CityRun(row.city_run_id) });
  };
}

export const handlers: Record<string, JobHandler> = {
  BANK_JOINED: onEvent(connectBank),
  RUN_STARTED: onEvent(startRun),
  RUN_ENDED: onEvent(endRun),
  MESSAGE: onEvent(receiveMessage),
  RULE_CHANGE: onEvent(changeRule),
};
