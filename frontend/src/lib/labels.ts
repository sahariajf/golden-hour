import type { Tone } from "@/components/ui/Badge";
import type { BankId, CaseSummary, Confidence, Freeze, Outcome, Run, Step } from "./types";

type Label = { text: string; tone: Tone };

export const BANKS: BankId[] = ["BCB", "DOEL", "NEON", "OHB", "SKY"];

export const HIDDEN = "Hidden: belongs to another bank";

export const STATE: Record<CaseSummary["state"], Label> = {
  WORKING: { text: "Working on it", tone: "neutral" },
  WAITING: { text: "Waiting for an answer", tone: "neutral" },
  CLOSED: { text: "Closed", tone: "neutral" },
};

export const OUTCOME: Record<Outcome, Label> = {
  RECOVERED: { text: "All money frozen", tone: "good" },
  PARTIAL: { text: "Part of the money frozen", tone: "frozen" },
  LOST: { text: "Money could not be saved", tone: "lost" },
  REJECTED: { text: "No action needed", tone: "neutral" },
  DUPLICATE: { text: "Already handled in another case", tone: "neutral" },
  RELEASED: { text: "Freeze lifted", tone: "good" },
  RELEASE_REFUSED: { text: "Freeze kept", tone: "frozen" },
};

/** The outcome says more than "Closed", so it takes its place. */
export const statusOf = (c: CaseSummary): Label => (c.outcome ? OUTCOME[c.outcome] : STATE[c.state]);

export const CONFIDENCE: Record<Confidence, Label> = {
  SURE: { text: "Sure", tone: "neutral" },
  PROBABLE: { text: "Probable", tone: "neutral" },
  UNSURE: { text: "Unsure", tone: "unsure" },
};

/** The same as a sentence, for people who see the list for the first time. */
export const HOW_SURE: Record<Confidence, string> = { SURE: "AI is sure", PROBABLE: "AI is fairly sure", UNSURE: "AI is unsure" };

export const FREEZE_STATUS: Record<Freeze["status"], Label> = {
  STARTING: { text: "Starting", tone: "neutral" },
  ACTIVE: { text: "Active", tone: "frozen" },
  UNDER_REVIEW: { text: "Under review", tone: "urgent" },
  LAPSED: { text: "Ended", tone: "lost" },
  RELEASED: { text: "Lifted", tone: "good" },
};

export const FREEZE_KIND: Record<Freeze["kind"], string> = { TEMPORARY: "Temporary", PERMANENT: "Permanent" };

export const STEP_KIND: Record<Step["kind"], string> = {
  EVENT: "What happened",
  LOOK_UP: "Look-up",
  DECISION: "Decision",
  ACTION: "Action",
  RESULT: "Result",
  ERROR: "Failed",
};

export const RUN_STATUS: Record<Run["status"], string> = { JOINING: "Starting", RUNNING: "Running", ENDED: "Ended" };
