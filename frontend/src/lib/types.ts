export type BankId = "BCB" | "DOEL" | "NEON" | "OHB" | "SKY";
export type Confidence = "SURE" | "PROBABLE" | "UNSURE";
export type Outcome = "RECOVERED" | "PARTIAL" | "LOST" | "REJECTED" | "DUPLICATE" | "RELEASED" | "RELEASE_REFUSED";

export interface Me {
  id: number;
  name: string;
  email: string;
  role: "ADMIN" | "OFFICER";
  bank: BankId | null;                 // null for the admin
  access: "PENDING" | "ACTIVE" | "SUSPENDED";
}

export interface CaseSummary {
  id: number;                          // use this in links
  label: string;                       // "K-4"
  runLabel: string;                    // "R-2"
  title: string;
  kind: "THEFT" | "RELEASE" | "OTHER";
  state: "WORKING" | "WAITING" | "CLOSED";
  outcome: Outcome | null;
  urgent: string | null;               // the reason, or null
  confidence: Confidence | null;
  unsure: string[];
  banks: BankId[];
  stolen: number;                      // whole Taka
  frozen: number;
  takenAsCash: number;
  llmCostUsd: number;
  openedAt: string;                    // city time
  updatedAt: string;
}

export interface Step {
  id: number;
  cityTime: string | null;
  realTime: string;
  kind: "EVENT" | "LOOK_UP" | "DECISION" | "ACTION" | "RESULT" | "ERROR";
  title: string;
  reason: string | null;
  result: string | null;
  documents: string[];
  evidence: string[];
  unsure: string[];
}

export interface MapAccount {
  id: string;                          // account id, or "CASH"
  bank: BankId | "CASH";
  owner: string | null;                // null if your bank may not see it
  isVictim: boolean;
  remaining: number;
  frozen: number;
}

export interface MapTransfer { ref: string; at: string; from: string; to: string; amount: number }

export interface CallerMessage {
  id: string;
  at: string;
  bank: BankId;
  customerName: string | null;         // null if your bank may not see it
  text: string | null;                 // null if your bank may not see it
  summary: string;
}

export interface CaseDetail extends CaseSummary {
  steps: Step[];
  accounts: MapAccount[];
  transfers: MapTransfer[];
  messages: CallerMessage[];
  freezes: Freeze[];
  linkedCases: { id: number; label: string; reason: string }[];
  messageToCaller: string | null;      // null while the case is open, or if your bank may not see it
  reportToBank: string | null;
  decisions: Decision[];               // what this person can mark as wrong
  corrections: Correction[];
  usedCorrections: UsedCorrection[];   // corrections of earlier cases that helped with this one
}

export interface Decision { about: "THEFT" | "ACCOUNT" | "RELEASE"; account: string | null; text: string }

export interface Correction {
  id: number;
  weDecided: string;
  reason: string;
  by: string;
  bank: BankId;
  at: string;
}

export interface UsedCorrection {
  id: number;
  bank: BankId;
  reason: string;
  how: string;
  fromCaseId: number;
  fromCaseLabel: string;
  fromRunLabel: string;
}

/** A question that we answered without a case. */
export interface Answer {
  id: string;
  at: string;
  bank: BankId;
  customerName: string;
  text: string;
  reply: string;
  documents: string[];
  llmCostUsd: number;
}

export interface Freeze {
  id: string;
  caseId: number | null;
  accountId: string;
  bank: BankId;
  amount: number;
  kind: "TEMPORARY" | "PERMANENT";
  status: "STARTING" | "ACTIVE" | "UNDER_REVIEW" | "LAPSED" | "RELEASED";
  minutesLeft: number | null;          // city minutes
}

export interface Notice { id: number; title: string; text: string; updatedAt: string }

export interface BankDocument {
  id: string; issuer: string; title: string; effective: string;
  inForce: boolean; hasPdf: boolean; body: string | null;
}

export interface AdminOverview {
  openCases: number;
  closedCases: number;
  llmCostUsd: number;
  failures: { id: number; at: string | null; what: string; error: string; caseId: number | null }[];
  activity: { id: number; at: string | null; title: string; banks: BankId[]; caseId: number | null }[];
}

export interface AdminBank {
  id: BankId;
  name: string;
  suspended: boolean;
  officers: { id: number; name: string; email: string; access: Me["access"] }[];
}

export interface Run { id: number; label: string; status: "JOINING" | "RUNNING" | "ENDED"; startedAt: string }
