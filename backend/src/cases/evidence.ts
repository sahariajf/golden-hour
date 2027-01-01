import { neededEvidence, type RuleInForce } from "../rules/choose.ts";
import type { EvidenceKind } from "../rules/types.ts";
import type { Transfer } from "../city/types.ts";
import { actionsOf, type CaseFile } from "./case-file.ts";

export type EvidenceIds = Partial<Record<EvidenceKind, string[]>>;

/** The ids we can send for each kind of evidence. A kind that we don't have is missing. */
export function evidenceFor(file: CaseFile, accountId: string, trace: string[], amount: number, stolen: Transfer[]): EvidenceIds {
  const statements = file.evidence.filter((item) => item.info === "HOW_IT_HAPPENED" || item.info === "SOURCE_OF_MONEY").map((item) => item.evidence_id);
  const approvals = actionsOf(file, "ESCALATE")
    .filter((action) => action.request.account_id === accountId && action.result?.status === "APPROVED" && action.request.amount >= amount)
    .map((action) => action.result!.evidence_id!);
  const ids: EvidenceIds = { TRACE: trace, ACCOUNT_CHECK: [accountId], CALLER_STATEMENT: statements.slice(0, 1), POLICE_REPORT: policeReports(file, stolen).slice(0, 1), APPROVAL: approvals.slice(-1) };
  return Object.fromEntries(Object.entries(ids).filter(([, list]) => list.length > 0));
}

/** A police report counts only if its amount and transaction match the bank records. */
function policeReports(file: CaseFile, stolen: Transfer[]): string[] {
  const readings = [...file.messages.flatMap((message) => message.understanding.files), ...file.evidence.flatMap((item) => item.files)];
  return readings
    .filter((reading) => reading.kind === "POLICE_REPORT" && stolen.some((transfer) => transfer.ref === reading.transfer_ref && transfer.amount === reading.amount))
    .map((reading) => reading.file_id);
}

export function kindsOf(ids: EvidenceIds): Set<EvidenceKind> {
  return new Set(Object.keys(ids) as EvidenceKind[]);
}

/** Only what the rule asks for. If the bank once said that something was missing, everything we have. */
export function pickEvidence(rule: RuleInForce["rule"], amount: number, ids: EvidenceIds, sendAll: boolean): string[] {
  const kinds = sendAll ? (Object.keys(ids) as EvidenceKind[]) : neededEvidence(rule, amount);
  return [...new Set(kinds.flatMap((kind) => ids[kind] ?? []))];
}
