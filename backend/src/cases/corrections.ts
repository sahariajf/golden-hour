import { saveUses, type CorrectionUse, type PastCorrection } from "../corrections/store.ts";
import { recordStep } from "../records/steps.ts";
import type { RunContext } from "../runs/context.ts";
import type { CaseFile } from "./case-file.ts";

/** Shows in the record that an officer's earlier correction helped with this decision. */
export async function recordUses(run: RunContext, file: CaseFile, given: PastCorrection[], uses: CorrectionUse[]): Promise<void> {
  for (const { id, how, correction } of await saveUses(file.id, given, uses)) {
    await recordStep({
      runId: run.runId,
      caseId: file.id,
      cityTime: run.clock.now().toISOString(),
      kind: "DECISION",
      title: correction.is_this_case ? "Thought again after an officer's correction" : "Used an officer's correction of an earlier case",
      reason: how,
      result: `The officer wrote: ${correction.officer_says}`,
      data: { correction: id, bank: correction.bank },
    });
  }
}
