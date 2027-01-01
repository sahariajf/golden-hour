import type { ActionRequest, ActionResult, AskInfo, Customer, CityFile, Freeze } from "../city/types.ts";
import type { ReleaseJudgement, TheftJudgement } from "../ai/judge.ts";
import type { FileReading, Understanding } from "../ai/understand.ts";
import { pool } from "../db/pool.ts";
import type { Trace } from "../trace/tracer.ts";

export interface MessageRow {
  message_id: string;
  bank: string;
  customer: Customer;
  text: string;
  transfer_ref: string | null;
  attachments: CityFile[];
  understanding: Understanding;
  /** What we already wrote to this caller. */
  reply: string | null;
}

export interface EvidenceRow {
  evidence_id: string;
  message_id: string;
  info: AskInfo;
  text: string;
  files: FileReading[];
}

export interface ActionRow {
  id: number;
  run_id: number;
  case_id: number;
  type: ActionRequest["type"];
  request: ActionRequest;
  idempotency_key: string;
  status: "SENDING" | "STARTED" | "UNKNOWN" | "FINISHED" | "FAILED";
  city_action_id: string | null;
  /** City time when the result comes. */
  ready_at: Date | null;
  result: ActionResult | null;
  created_at: Date;
}

export interface FreezeRow {
  freeze_id: string;
  case_id: number;
  account_id: string;
  bank: string;
  amount: number;
  kind: Freeze["kind"];
  status: Freeze["status"];
  basis: string;
  started_at: Date | null;
  renewed_at: Date | null;
  ends_at: Date | null;
}

export interface CaseRow {
  id: number;
  run_id: number;
  city_case_id: string;
  kind: "THEFT" | "RELEASE" | "OTHER";
  title: string;
  theft_refs: string[];
  trace: Trace | null;
  judgement: TheftJudgement | ReleaseJudgement | null;
  judged_facts: string | null;
  owners: Record<string, string>;
  closed_at: Date | null;
}

/** Everything we know about one case, as saved in our database. */
export interface CaseFile extends CaseRow {
  messages: MessageRow[];
  evidence: EvidenceRow[];
  actions: ActionRow[];
  freezes: FreezeRow[];
}

export async function loadCase(caseId: number): Promise<CaseFile> {
  const [cases, messages, evidence, actions, freezes] = await Promise.all([
    pool.query<CaseRow>("SELECT * FROM cases WHERE id = $1", [caseId]),
    pool.query<MessageRow>("SELECT * FROM messages WHERE case_id = $1 ORDER BY city_time, message_id", [caseId]),
    pool.query<EvidenceRow>("SELECT * FROM evidence WHERE case_id = $1 ORDER BY created_at", [caseId]),
    pool.query<ActionRow>("SELECT * FROM actions WHERE case_id = $1 ORDER BY id", [caseId]),
    pool.query<FreezeRow>("SELECT * FROM freezes WHERE case_id = $1", [caseId]),
  ]);
  const row = cases.rows[0];
  if (!row) throw new Error(`Case ${caseId} is missing`);
  return { ...row, messages: messages.rows, evidence: evidence.rows, actions: actions.rows, freezes: freezes.rows };
}

const WAITING: ActionRow["status"][] = ["SENDING", "STARTED", "UNKNOWN"];

export function isWaiting(action: ActionRow): boolean {
  return WAITING.includes(action.status);
}

export function actionsOf<T extends ActionRequest["type"]>(file: CaseFile, type: T): (ActionRow & { request: Extract<ActionRequest, { type: T }> })[] {
  return file.actions.filter((action) => action.type === type) as (ActionRow & { request: Extract<ActionRequest, { type: T }> })[];
}

/** Did we already ask for this, whatever the answer was? */
export function wasAsked(file: CaseFile, info: AskInfo): boolean {
  return actionsOf(file, "ASK_CALLER").some((action) => action.request.info === info && action.status !== "FAILED");
}

/** Is an answer still on its way? */
export function isAnswerComing(file: CaseFile, info: AskInfo): boolean {
  const answered = file.evidence.some((item) => item.info === info);
  return !answered && actionsOf(file, "ASK_CALLER").some((action) => action.request.info === info && (isWaiting(action) || action.result?.status === "LATER"));
}

export function answersOf(file: CaseFile): { asked: string; text: string }[] {
  return file.evidence.map((item) => ({ asked: item.info, text: [item.text, ...item.files.map((reading) => `File: ${reading.summary}`)].join("\n") }));
}

export const HOLDS_MONEY: Freeze["status"][] = ["STARTING", "ACTIVE", "UNDER_REVIEW"];
