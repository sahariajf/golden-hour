import type { AskInfo } from "../city/types.ts";
import type { CaseFile, MessageRow } from "./case-file.ts";

/** Whom to ask. The owner of the stolen money knows most and has the papers, also if somebody else wrote first. */
export function callerToAsk(file: Pick<CaseFile, "messages" | "trace">): MessageRow {
  const victim = file.trace?.trail[0]?.from;
  const owner = file.messages.find((message) => victim !== undefined && message.customer.accounts.includes(victim));
  return owner ?? file.messages.find((message) => message.understanding.own_account) ?? file.messages[0]!;
}

/** Do we have this already, or did we ask the right caller, whatever the answer was? */
export function wasAsked(file: CaseFile, info: AskInfo): boolean {
  const { message_id } = callerToAsk(file);
  return (
    file.evidence.some((item) => item.info === info) ||
    file.actions.some(
      ({ request, status }) => request.type === "ASK_CALLER" && request.info === info && request.message_id === message_id && status !== "FAILED",
    )
  );
}
