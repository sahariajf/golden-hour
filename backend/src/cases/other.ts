import { writeToCaller } from "../ai/write.ts";
import type { RunContext } from "../runs/context.ts";
import type { CaseFile } from "./case-file.ts";
import { closeCase } from "./close.ts";

/** A quarrel about goods, or a court paper: nothing that a fraud desk may act on. */
export async function refuseOther(run: RunContext, file: CaseFile): Promise<void> {
  const first = file.messages[0]!;
  const isCourt = first.understanding.kind === "COURT_ORDER";
  const facts = isCourt
    ? ["The fraud desk can't hold or free an account because of a court paper.", "The court sends its order to the legal office of the bank that holds the account, and only that office can act."]
    : ["This looks like a disagreement about a purchase or a payment, not a theft, so we can't freeze the other person's money.", "Please talk to the seller or the other person first. If that doesn't help, your bank can take a complaint."];
  await closeCase(run, file, {
    outcome: "REJECTED",
    messageToCaller: await writeToCaller({ language: first.understanding.language, message: first.text, facts }, { runId: run.runId, caseId: file.id }),
    bankFacts: { kind: first.understanding.kind, contradictions: first.understanding.contradictions },
    evidence: first.transfer_ref ? [first.transfer_ref] : [],
    reason: isCourt ? "Only the bank's legal office handles court orders." : "The message describes a disagreement, not a theft. Freezing would hurt someone who may have done nothing wrong.",
    documents: isCourt ? ["CN-04"] : [],
  });
}
