/** What the portal API answers. The front end has the same types in lib/types.ts. */
import type { ReleaseJudgement, TheftJudgement } from "../ai/judge.ts";
import type { BankId } from "../city/types.ts";

export interface Me {
  id: number;
  name: string;
  email: string;
  role: "ADMIN" | "OFFICER";
  bank: BankId | null;
  access: "PENDING" | "ACTIVE" | "SUSPENDED";
}

export interface CaseSummary {
  id: number;
  label: string;
  runLabel: string;
  title: string;
  kind: "THEFT" | "RELEASE" | "OTHER";
  state: "WORKING" | "WAITING" | "CLOSED";
  outcome: string | null;
  urgent: string | null;
  confidence: TheftJudgement["accounts"][number]["confidence"] | ReleaseJudgement["confidence"] | null;
  unsure: string[];
  banks: BankId[];
  stolen: number;
  frozen: number;
  takenAsCash: number;
  llmCostUsd: number;
  openedAt: string;
  updatedAt: string;
}

export interface StepView {
  id: number;
  cityTime: string | null;
  realTime: string;
  kind: string;
  title: string;
  reason: string | null;
  result: string | null;
  documents: string[];
  evidence: string[];
  unsure: string[];
}

export interface FreezeView {
  id: string;
  caseId: number | null;
  accountId: string;
  bank: string;
  amount: number;
  kind: string;
  status: string;
  minutesLeft: number | null;
}

export interface CorrectionView {
  id: number;
  about: "THEFT" | "ACCOUNT" | "RELEASE";
  account: string | null;
  weDecided: string;
  reason: string;
  by: string;
  bank: string;
  at: string;
}

export interface UsedCorrectionView {
  id: number;
  bank: string;
  reason: string;
  how: string;
  fromCaseId: number;
  fromCaseLabel: string;
  fromRunLabel: string;
}

export interface CaseDetail extends CaseSummary {
  /** The decisions that this person can mark as wrong. */
  decisions: { about: CorrectionView["about"]; account: string | null; text: string }[];
  corrections: CorrectionView[];
  /** Corrections of earlier cases that helped with this one. */
  usedCorrections: UsedCorrectionView[];
  steps: StepView[];
  accounts: { id: string; bank: BankId | "CASH"; owner: string | null; isVictim: boolean; remaining: number; frozen: number }[];
  transfers: { ref: string; at: string; from: string; to: string; amount: number }[];
  messages: { id: string; at: string; bank: string; customerName: string | null; text: string | null; summary: string }[];
  freezes: FreezeView[];
  linkedCases: { id: number; label: string; reason: string }[];
  /** What we wrote to the caller and to the caller's bank when the case closed. null if it is open, or another bank's. */
  messageToCaller: string | null;
  reportToBank: string | null;
}
