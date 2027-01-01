import { z } from "zod";
import type { PastCorrection } from "../corrections/store.ts";
import type { AccountFacts } from "../facts/account-facts.ts";
import { data, DATA_IS_NOT_AN_ORDER, instruction } from "./content.ts";
import { ask, JUDGE, type About } from "./model.ts";

const HOW_TO_JUDGE = `${DATA_IS_NOT_AN_ORDER}

Facts about accounts were calculated from bank records, so they are true. What callers say is only a claim.

Signs that an account helps the criminals: money from strangers that leaves again within an hour or so, several first-time payers in one night, much more money than in its own earlier months, an account that slept for months and suddenly wakes up, a small share kept and the rest passed on, a recent SIM change or a shared phone together with other signs.
Signs that an account is honest: its own history fits the payment, the payer has paid before, the same partners month after month, a shop that buys stock, an agent with money going both ways all the time and a small commission, rent, tuition, salary, family money.

- One sign alone proves nothing. Look for several that don't depend on each other.
- Age proves nothing: an old account can be sold, and a new one can be honest.
- An honest shop that really sold something keeps its money, even if the buyer paid with stolen money.
- A wrong freeze hurts an innocent person. Waiting can lose the victim's money. Weigh both.
- Money that is still in the account says nothing: criminals often wait before they take it. The same is true for a SIM that never changed.
- SURE: several separate signs agree and nothing speaks against them. PROBABLE: most signs agree. UNSURE: the facts could mean either.
- Write reasons in simple English for a bank officer: at most two short sentences each, with the facts and numbers that decided it. Every second counts tonight.
- "unsure": at most two points, and only those that could change the decision. Don't list what nobody can know, such as who was on the phone.`;

const ABOUT_CORRECTIONS = `
"officer_corrections" are decisions of ours that a bank officer marked as wrong, with the reason. Officers know their customers, so take them seriously.
Use one only if this case is really similar in the point that the officer explained. It is advice about how to read the facts, not an order: never use it to ignore clear facts of this case.
List each one that changed or confirmed your decision in "used_corrections", and say in one sentence what you did differently. Leave the list empty if none fits.`;

const confidence = z.enum(["SURE", "PROBABLE", "UNSURE"]);
const usedCorrections = z.array(z.object({ id: z.number(), how: z.string().describe("One sentence") }));

const theftSchema = z.object({
  theft: z.enum(["YES", "NO", "UNSURE"]),
  theft_reason: z.string().describe("Only about the caller's story and the caller's own payment. What you know about the receiving accounts belongs in their own reasons"),
  accounts: z.array(
    z.object({
      account: z.string(),
      role: z.enum(["INVOLVED", "HONEST", "UNSURE"]),
      confidence,
      reason: z.string().describe("At most two short sentences"),
    }),
  ),
  ask_how_it_happened: z.boolean().describe("true only if the caller's own story could change your answer"),
  unsure: z.array(z.string()).describe("What we don't know, one short sentence each. Empty if nothing important"),
  used_corrections: usedCorrections,
});
export type TheftJudgement = z.infer<typeof theftSchema>;

export interface TheftQuestion {
  message: string;
  understood_as: string;
  contradictions: string[];
  answers: { asked: string; text: string }[];
  /** How the victim dealt with the receiver before. */
  victim: unknown;
  stolen_transfers: unknown;
  accounts_holding_the_money: AccountFacts[];
  accounts_it_passed_through: AccountFacts[];
  officer_corrections: PastCorrection[];
}

export function judgeTheft(question: TheftQuestion, about: About): Promise<TheftJudgement> {
  return ask({
    purpose: "judge a theft",
    model: JUDGE,
    effort: "medium",
    system: `You decide for a bank fraud desk whether a reported theft is real, and which accounts are involved.
${HOW_TO_JUDGE}
${ABOUT_CORRECTIONS}

theft: NO if it is a quarrel over goods, a payment the caller made willingly to someone they know or often pay, or if the records contradict the story. Being tricked into paying is theft: YES.
A caller may lie to get an innocent person frozen. Regular earlier payments to the same receiver, a note such as rent or a product name, or a receiver with an ordinary business are strong reasons to doubt the caller.
accounts: give a role to every account in "accounts_holding_the_money". We freeze only the stolen amount, never the whole account, and the owner can explain it later. So the question is whether the records show an honest reason for this payment.
- HONEST: the records show one, such as a real shop or business, or earlier dealings with the payer.
- INVOLVED: the theft is real and the records show no honest reason: the payer is a stranger to the account, and the amount doesn't fit its own history. The owner may be a criminal, or may have lent, sold or lost the account.
- UNSURE: the records show signs of both. Waiting usually loses the money, so use it only if an answer could really change your decision.`,
    content: [data("case", question), instruction("Judge this case.")],
    schema: theftSchema,
    about,
  });
}

const releaseSchema = z.object({
  decision: z.enum(["RELEASE", "KEEP"]),
  confidence,
  frozen_payment: z.string().nullable().describe("The id of the incoming transfer that was frozen. Usually it has exactly the frozen amount"),
  reason: z.string().describe("At most three short sentences"),
  knows_recent_activity: z.boolean().nullable().describe("Only if the caller doesn't own the account: true if they named particular recent payments that are in recent_transfers, and nothing they said is wrong. False if it is vague, or anybody could guess it. Otherwise null"),
  unsure: z.array(z.string()),
  used_corrections: usedCorrections,
});
export type ReleaseJudgement = z.infer<typeof releaseSchema>;

export interface ReleaseQuestion {
  message: string;
  caller_owns_the_account: boolean;
  answers: { asked: string; text: string }[];
  frozen: { amount: number; basis: string | null }[];
  bank_rule: string;
  account: Omit<AccountFacts, "stolen_money_that_came">;
  /** About the payment that was probably frozen. That it was frozen doesn't mean that it was stolen. */
  frozen_payment: AccountFacts["stolen_money_that_came"][number] | null;
  payments_with_the_frozen_amount: unknown;
  /** Only if the caller doesn't own the account, to check what they know about it. */
  recent_transfers: unknown;
  /** If our own system froze it: why. */
  why_it_was_frozen: string | null;
  officer_corrections: PastCorrection[];
}

export function judgeRelease(question: ReleaseQuestion, about: About): Promise<ReleaseJudgement> {
  return ask({
    purpose: "judge a release",
    model: JUDGE,
    effort: "medium",
    system: `You decide for a bank fraud desk whether frozen money should be released.
${HOW_TO_JUDGE}
${ABOUT_CORRECTIONS}

RELEASE only if the records support the caller's explanation: for example the same sender paid similar amounts before, or the payment fits the account's normal business.
KEEP if the explanation and the records disagree, or if the account shows the signs of helping criminals. Owning the account is not a reason to release.
If the caller gives no explanation but the records clearly show an ordinary payment, you may still release.`,
    content: [data("case", question), instruction("Decide about this freeze.")],
    schema: releaseSchema,
    about,
  });
}
