import { BANKS } from "./labels";
import type { BankId, CaseSummary, Freeze } from "./types";

export interface MoneyTotals {
  stolen: number;
  frozen: number;
  /** Open cases: it can still be frozen. */
  notYet: number;
  /** Closed cases: neither frozen nor seen as cash. */
  notSaved: number;
  cash: number;
}

/**
 * Adds up the thefts. A duplicate would count the same money twice, and a rejected case was no theft.
 */
export function addUpMoney(cases: CaseSummary[]): MoneyTotals {
  const totals: MoneyTotals = { stolen: 0, frozen: 0, notYet: 0, notSaved: 0, cash: 0 };
  for (const c of cases) {
    if (c.kind !== "THEFT" || c.outcome === "DUPLICATE" || c.outcome === "REJECTED") continue;
    const rest = Math.max(0, c.stolen - c.frozen - c.takenAsCash);
    totals.stolen += c.stolen;
    totals.frozen += c.frozen;
    totals.cash += c.takenAsCash;
    totals[c.state === "CLOSED" ? "notSaved" : "notYet"] += rest;
  }
  return totals;
}

/** The same states as in the backend, so that the banks add up to the money saved. */
const HOLDS_MONEY: Freeze["status"][] = ["STARTING", "ACTIVE", "UNDER_REVIEW"];

/** What is frozen now at each bank. All five banks are in it, also with nothing. */
export function frozenByBank(freezes: Freeze[]): { bank: BankId; amount: number }[] {
  const held = freezes.filter((f) => HOLDS_MONEY.includes(f.status));
  return BANKS.map((bank) => ({
    bank,
    amount: held.filter((f) => f.bank === bank).reduce((sum, f) => sum + f.amount, 0),
  })).sort((a, b) => b.amount - a.amount);
}

/** Temporary freezes that are nearly over, the most urgent first. */
export function endingSoon(freezes: Freeze[], within: number): { freeze: Freeze; minutes: number }[] {
  return freezes
    .flatMap((freeze) => (freeze.minutesLeft === null ? [] : [{ freeze, minutes: freeze.minutesLeft }]))
    .filter(({ freeze, minutes }) => freeze.kind === "TEMPORARY" && freeze.status === "ACTIVE" && minutes <= within)
    .sort((a, b) => a.minutes - b.minutes);
}
