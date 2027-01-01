import { hidePhones } from "./private.ts";
import { pool, type Db } from "../db/pool.ts";

export interface Step {
  runId: number;
  caseId?: number;
  messageId?: string;
  cityTime?: string;
  kind: "EVENT" | "LOOK_UP" | "DECISION" | "ACTION" | "RESULT" | "ERROR";
  title: string;
  reason?: string;
  result?: string;
  documents?: string[];
  evidence?: string[];
  unsure?: string[];
  data?: unknown;
}

/** Adds one line to the record that a bank officer reads. */
export async function recordStep(step: Step, db: Db = pool): Promise<void> {
  await db.query(
    `INSERT INTO steps (run_id, case_id, message_id, city_time, kind, title, reason, result, documents, evidence, unsure, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      step.runId,
      step.caseId ?? null,
      step.messageId ?? null,
      step.cityTime ?? null,
      step.kind,
      hidePhones(step.title),
      step.reason ? hidePhones(step.reason) : null,
      step.result ? hidePhones(step.result) : null,
      step.documents ?? [],
      step.evidence ?? [],
      step.unsure ?? [],
      step.data === undefined ? null : JSON.stringify(step.data),
    ],
  );
}
