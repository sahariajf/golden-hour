/**
 * What an officer of one bank may see of a case (our answer to City Notice 2):
 * - a case, if a customer wrote through their bank or the money touched their accounts
 * - the path and the amounts at all banks, because a freeze can't be understood without them
 * - owners, reasons and ordinary payments only for accounts of their own bank
 * - the customer's words and the letters to the customer only if the customer wrote through their bank
 * The admin runs the service and sees everything.
 */
import { bankOfAccount } from "../city/banks.ts";
import type { BankId } from "../city/types.ts";
import type { Trace } from "../trace/tracer.ts";
import type { Me, StepView } from "./types.ts";

export const HIDDEN = "Hidden: belongs to another bank";

export interface CaseParts {
  messageBanks: BankId[];
  trace: Trace | null;
  freezeBanks: BankId[];
  accountId: string | null;
}

export function banksOfCase({ messageBanks, trace, freezeBanks, accountId }: CaseParts): BankId[] {
  const accounts = [...(trace?.trail ?? []).flatMap((step) => [step.from, step.to]), ...(accountId ? [accountId] : [])];
  const fromAccounts = accounts.map(bankOfAccount).filter((bank) => bank !== undefined);
  return [...new Set([...messageBanks, ...fromAccounts, ...freezeBanks])];
}

/** The banks that may see the customer's own side: where they wrote, and where the stolen account is. */
export function homeBanks({ messageBanks, trace, accountId }: CaseParts): Set<BankId> {
  const receivers = new Set(trace?.trail.map((step) => step.to));
  const victims = (trace?.trail ?? []).map((step) => step.from).filter((id) => !receivers.has(id));
  return new Set([...messageBanks, ...[...victims, ...(accountId ? [accountId] : [])].map(bankOfAccount).filter((bank) => bank !== undefined)]);
}

export const seesAccount = (me: Me, accountId: string): boolean => me.role === "ADMIN" || bankOfAccount(accountId) === me.bank;

/** A doubt that names an account is only for the bank of that account. */
export const doubtsFor = (me: Me, doubts: string[]): string[] => doubts.filter((text) => accountsIn(text).every((id) => seesAccount(me, id)));

export interface StepRow extends StepView {
  message_id: string | null;
  data: { request?: { type?: string; account_id?: string }; judgement?: string; seen_on?: string; correction?: number; bank?: string } | null;
}

/** One step as this person may see it, or null if it doesn't concern them. */
export function stepFor(me: Me, step: StepRow, parts: CaseParts): StepView | null {
  const { message_id: _message, data, ...view } = step;
  if (me.role === "ADMIN" || !me.bank) return view;
  const isHome = homeBanks(parts).has(me.bank);
  const hearsCaller = parts.messageBanks.includes(me.bank);
  const own = { ...view, unsure: doubtsFor(me, view.unsure) };

  // A watched account shows all its payments, and most of them are ordinary ones of another bank's customer.
  if (data?.seen_on && !seesAccount(me, data.seen_on)) {
    const isStolenMoney = parts.trace?.trail.some((item) => view.evidence.includes(item.ref));
    return isStolenMoney ? own : null;
  }
  // What an officer wrote stays in their own bank.
  if (data?.correction) return data.bank === me.bank ? own : { ...own, reason: HIDDEN, result: HIDDEN };
  const isCallersWords = view.title.startsWith("The caller answered") || view.title.startsWith("Told the caller");
  if (isCallersWords && !hearsCaller) return { ...own, result: HIDDEN };
  if (data?.judgement === "THEFT") return { ...own, reason: isHome ? own.reason : HIDDEN, result: hideOtherAccounts(me, own.result) };
  if (view.title.startsWith("Closed the case") && !isHome) return { ...own, reason: HIDDEN };
  const account = data?.request?.account_id;
  if (account && !seesAccount(me, account)) return { ...own, reason: onlyTheRule(own.reason) };
  return own;
}

/** Each line of a judgement is about one account, such as "NB-4471 is involved (sure): ...". */
function hideOtherAccounts(me: Me, result: string | null): string | null {
  return (
    result
      ?.split("\n")
      .map((line) => {
        const [, id, verdict] = line.match(/^([A-Z]{2}-\d+) (is \w+ \(\w+\)):/) ?? [];
        return id && !seesAccount(me, id) ? `${id} ${verdict}. ${HIDDEN}` : line;
      })
      .join("\n") ?? null
  );
}

function onlyTheRule(reason: string | null): string | null {
  if (!reason) return reason;
  const rule = reason.indexOf("Rule: ");
  return rule >= 0 ? reason.slice(rule) : reason;
}

function accountsIn(text: string): string[] {
  return text.match(/\b(?:BC|DW|NB|OH|SK)-\d+\b/g) ?? [];
}
