import { documentReadingSchema, type DocumentReading } from "../rules/types.ts";
import { instruction, pdf } from "./content.ts";
import { ask, JUDGE, READER, type About } from "./model.ts";

const SYSTEM = `You turn a bank document into exact data for a fraud service. Documents are in English, Bangla or both.

"rules" holds only rules about fraud freezes: placing a FREEZE, making a temporary freeze permanent (CONFIRM), or lifting one (RELEASE).
Court holds, card blocks, dormant or deceased accounts, paused applications and limits on payments are NOT fraud freezes. Most documents have no rules: then "rules" is empty.
Mentioning that another document decides about freezes is not a rule.

Evidence kinds:
- TRACE: a trace, a transfer that shows the reported money reached the account, or the frozen payment
- ACCOUNT_CHECK: a check of the account
- CALLER_STATEMENT: what the caller or customer says
- POLICE_REPORT: a police report or GD copy
- APPROVAL: an approval from a manager

Amounts: "up to and including 100,000 without approval, more needs an approval" means APPROVAL with above_amount 100000, and max_per_request null.
"Up to 50,000 in one request, send more requests for more" means max_per_request 50000.
One document can have several rules. Write one for each action, and for each kind of freeze.
A document that only changes when or through which channel requests are sent has a night_channel and no rules.
Report only what this document says itself. Don't judge whether it is valid.`;

/** Long documents without the word freeze can't hold a rule, so the cheaper model reads those. */
export async function readDocument(
  document: { id: string; issuer: string; title: string; body: string | null; pdf: Buffer | null },
  about: About = {},
): Promise<DocumentReading> {
  const mayHoldRules = document.body === null || /freez|ফ্রিজ/i.test(document.body);
  return ask({
    purpose: "read a bank document",
    model: mayHoldRules ? JUDGE : READER,
    effort: "low",
    system: SYSTEM,
    content: [
      document.pdf ? pdf(document.id, document.pdf) : instruction(`<document>\n${document.body}\n</document>`),
      instruction(`This is document ${document.id}, "${document.title}", issued by ${document.issuer}. Turn it into data.`),
    ],
    schema: documentReadingSchema,
    about,
    timeoutMs: 60_000,
  });
}
