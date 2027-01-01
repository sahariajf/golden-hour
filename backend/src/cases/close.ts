import { writeToBank } from "../ai/write.ts";
import { CityError } from "../city/client.ts";
import { pool } from "../db/pool.ts";
import { recordStep } from "../records/steps.ts";
import type { RunContext } from "../runs/context.ts";
import type { CaseFile } from "./case-file.ts";

export type Outcome = "RECOVERED" | "PARTIAL" | "LOST" | "REJECTED" | "DUPLICATE" | "RELEASED" | "RELEASE_REFUSED";

interface Closing {
  outcome: Outcome;
  messageToCaller: string;
  bankFacts: unknown;
  evidence: string[];
  reason: string;
  documents?: string[];
  unsure?: string[];
}

/** Closes a case in the city and in our records. Closing is final. */
export async function closeCase(run: RunContext, file: CaseFile, closing: Closing): Promise<void> {
  const evidence = [...new Set(closing.evidence)];
  const report = await writeToBank({ reported: file.messages.map((message) => message.understanding.summary), outcome: closing.outcome, reason: closing.reason, details: closing.bankFacts, unsure: closing.unsure ?? [] }, { runId: run.runId, caseId: file.id });
  try {
    await run.city.closeCase(file.city_case_id, { outcome: closing.outcome, message_to_caller: closing.messageToCaller, report_to_bank: report, evidence });
  } catch (error) {
    if (!(error instanceof CityError && error.code === "CASE_CLOSED")) throw error;
  }
  await pool.query("UPDATE cases SET outcome = $2, closed_at = now(), message_to_caller = $3, report_to_bank = $4 WHERE id = $1", [file.id, closing.outcome, closing.messageToCaller, report]);
  await recordStep({
    runId: run.runId,
    caseId: file.id,
    cityTime: run.clock.now().toISOString(),
    kind: "DECISION",
    title: `Closed the case: ${closing.outcome.toLowerCase().replaceAll("_", " ")}`,
    reason: closing.reason,
    documents: closing.documents,
    evidence,
    unsure: closing.unsure,
  });
}

/** Writing the last messages and closing takes about this long. */
const CLOSING_SECONDS = 15;

/** The very last moment to close a case, for one that still waits for an answer of a bank. */
export function latestClosing(run: RunContext): Date {
  return new Date(run.clock.endsAt.getTime() - (CLOSING_SECONDS / run.clock.secondsPerMinute) * 60_000);
}

/** How long before the end of the run we close what is still open: 5 city minutes, or 25 real seconds if the clock is fast. */
export function closingMinutes(run: RunContext): number {
  return Math.max(5, 25 / run.clock.secondsPerMinute);
}
