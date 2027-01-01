import type { ActionRow, CaseFile } from "../cases/case-file.ts";
import { caseLane } from "../cases/wake.ts";
import { CityError } from "../city/client.ts";
import type { ActionRequest } from "../city/types.ts";
import { pool } from "../db/pool.ts";
import { recordStep, type Step } from "../records/steps.ts";
import type { RunContext } from "../runs/context.ts";
import { addJob } from "../worker/queue.ts";

/** A bank that didn't answer may still have done what we asked. We check after this many city minutes. */
const CHECK_AFTER_MINUTES = 1;

type Why = Pick<Step, "title" | "reason" | "documents" | "evidence" | "unsure">;

/** Saves an action, sends it, and records why we did it. Never throws because of a bank. */
export async function startAction(run: RunContext, file: CaseFile, request: ActionRequest, why: Why): Promise<void> {
  const { rows } = await pool.query<ActionRow>(
    "INSERT INTO actions (run_id, case_id, type, request) VALUES ($1, $2, $3, $4) RETURNING *",
    [run.runId, file.id, request.type, request],
  );
  const action = rows[0]!;
  file.actions.push(action);
  await recordStep({ ...why, runId: run.runId, caseId: file.id, cityTime: run.clock.now().toISOString(), kind: "ACTION", data: { action: action.id, request } });
  await sendAction(run, file.city_case_id, action);
}

/** Sends with the same key each time, so that a bank can recognise a repeated request. */
export async function sendAction(run: RunContext, cityCaseId: string, action: ActionRow): Promise<void> {
  try {
    const started = await run.city.startAction(cityCaseId, action.request, action.idempotency_key);
    await pool.query("UPDATE actions SET status = 'STARTED', city_action_id = $2, ready_at = $3 WHERE id = $1", [action.id, started.action_id, started.ready_at]);
    action.status = "STARTED";
    action.ready_at = new Date(started.ready_at);
  } catch (error) {
    const didNotHappen = error instanceof CityError && error.status !== 504;
    action.status = didNotHappen ? "FAILED" : "UNKNOWN";
    action.result = { status: "REJECTED", reason: error instanceof CityError ? error.code : "NO_ANSWER" };
    await pool.query("UPDATE actions SET status = $2, result = $3 WHERE id = $1", [action.id, action.status, didNotHappen ? action.result : null]);
    await recordStep({
      runId: run.runId,
      caseId: action.case_id,
      cityTime: run.clock.now().toISOString(),
      kind: "ERROR",
      title: didNotHappen ? "The bank did not take the request" : "The bank did not answer",
      reason: didNotHappen ? undefined : "The request may or may not have worked, so we check before we repeat it.",
      result: error instanceof Error ? error.message : String(error),
      data: { action: action.id },
    });
    if (!didNotHappen) await checkLater(run, action);
  }
}

export async function checkLater(run: RunContext, action: Pick<ActionRow, "id" | "case_id">, minutes = CHECK_AFTER_MINUTES): Promise<void> {
  await addJob(pool, {
    runId: run.runId,
    lane: caseLane(action.case_id),
    kind: "CHECK_ACTION",
    payload: { actionId: action.id },
    priority: 15,
    runAt: new Date(Date.now() + minutes * run.clock.secondsPerMinute * 1000),
  });
}

/** After a restart, actions that were just being sent may or may not have reached the bank. */
export async function checkInterruptedActions(): Promise<void> {
  const { rows } = await pool.query<{ id: number; run_id: number; case_id: number }>(
    "UPDATE actions SET status = 'UNKNOWN' WHERE status = 'SENDING' RETURNING id, run_id, case_id",
  );
  for (const action of rows) {
    await addJob(pool, { runId: action.run_id, lane: caseLane(action.case_id), kind: "CHECK_ACTION", payload: { actionId: action.id }, priority: 15 });
  }
}
