import type { Account, AccountTransfer } from "../city/types.ts";
import { cityDay } from "../runs/clock.ts";
import type { Arrival } from "../trace/ledger.ts";
import type { ReadDocument } from "../rules/types.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** "Tonight" for the city: what happened in the last hours before now. */
const TONIGHT_HOURS = 8;
/** Money that leaves within this time after it came has passed through. */
const PASS_THROUGH_MINUTES = 90;

export interface AccountFacts {
  account: string;
  bank: string;
  full_records: boolean;
  type: string;
  age_in_days: number;
  months_with_activity_before_this_one: number;
  average_month_in: number | null;
  average_month_out: number | null;
  this_month_in: number;
  this_month_in_compared_with_average: string;
  usual_for_this_type: string | null;
  tonight: {
    money_in: number;
    money_out: number;
    taken_as_cash: number;
    payers_for_the_first_time: number;
    payers_known_before: number;
    times_money_came_in_and_most_left_soon: number;
  };
  stolen_money_that_came: {
    transfer: string;
    at: string;
    amount: number;
    memo: string | null;
    sender_had_paid_before: number | boolean | null;
    minutes_until_most_of_it_left: number | null;
    part_still_there: string;
  }[];
  regular_partners: string[];
  recent_payments_in: string[];
  sim_change: string;
  phone_also_on: string[];
}

interface Input {
  account: Account;
  transfers: AccountTransfer[];
  arrivals: Arrival[];
  now: Date;
  library: ReadDocument[];
  /** Other accounts of the same case, to see who shares a phone. */
  others?: Account[];
}

/** Calculates what matters about an account, so that the AI never has to count or add up. */
export function accountFacts({ account, transfers, arrivals, now, library, others = [] }: Input): AccountFacts {
  const thisMonth = cityDay(now).slice(0, 7);
  const before = account.monthly.filter((month) => month.month !== thisMonth);
  const current = account.monthly.find((month) => month.month === thisMonth);
  const averageIn = average(before.map((month) => month.in));
  const inOrder = transfers.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const tonight = inOrder.filter((transfer) => now.getTime() - Date.parse(transfer.at) <= TONIGHT_HOURS * HOUR);
  const payers = tonight.filter((transfer) => transfer.dir === "IN" && transfer.other_bank !== "CASH");
  const firstTime = payers.filter((transfer) => !hadPaidBefore(transfer, inOrder));

  return {
    account: account.account_id,
    bank: account.bank,
    full_records: account.view === "FULL",
    type: account.type,
    age_in_days: Math.floor((now.getTime() - Date.parse(account.opened)) / DAY),
    months_with_activity_before_this_one: before.filter((month) => month.count > 0).length,
    average_month_in: averageIn,
    average_month_out: average(before.map((month) => month.out)),
    this_month_in: current?.in ?? 0,
    this_month_in_compared_with_average: averageIn ? `${((current?.in ?? 0) / averageIn).toFixed(1)} times the average of earlier months` : "no earlier months",
    usual_for_this_type: usualFor(account, library),
    tonight: {
      money_in: sum(tonight, "IN"),
      money_out: sum(tonight, "OUT"),
      taken_as_cash: sum(tonight.filter((transfer) => transfer.other_bank === "CASH"), "OUT"),
      payers_for_the_first_time: new Set(firstTime.map((transfer) => transfer.other ?? transfer.ref)).size,
      payers_known_before: new Set(payers.filter((transfer) => !firstTime.includes(transfer)).map((transfer) => transfer.other ?? transfer.ref)).size,
      times_money_came_in_and_most_left_soon: tonight.filter((transfer) => transfer.dir === "IN" && minutesUntilGone(transfer, inOrder) !== null).length,
    },
    stolen_money_that_came: arrivals.map((arrival) => describeArrival(arrival, inOrder)),
    regular_partners: regularPartners(inOrder),
    recent_payments_in: inOrder
      .filter((transfer) => transfer.dir === "IN")
      .slice(-8)
      .map((transfer) => `${transfer.at.slice(0, 16)} ${transfer.amount} Tk from ${transfer.other ?? transfer.other_bank}${transfer.memo ? `, note "${transfer.memo}"` : ""}`),
    sim_change: simChange(account, now),
    phone_also_on: account.view === "FULL" ? sharesPhone(account.account_id, account.phone, others) : [],
  };
}

function describeArrival(arrival: Arrival, inOrder: AccountTransfer[]): AccountFacts["stolen_money_that_came"][number] {
  const transfer = inOrder.find((item) => item.ref === arrival.ref);
  const left = transfer ? outWithin(transfer, inOrder, Number.POSITIVE_INFINITY) : 0;
  return {
    transfer: arrival.ref,
    at: arrival.at,
    amount: arrival.amount,
    memo: transfer?.memo ?? null,
    sender_had_paid_before: !transfer ? null : (transfer.dealt_before ?? earlierPayments(transfer, inOrder)),
    minutes_until_most_of_it_left: transfer ? minutesUntilGone(transfer, inOrder) : null,
    part_still_there: `${Math.max(0, Math.round((1 - left / arrival.amount) * 100))}%`,
  };
}

function hadPaidBefore(transfer: AccountTransfer, inOrder: AccountTransfer[]): boolean {
  return transfer.dealt_before ?? earlierPayments(transfer, inOrder) > 0;
}

function earlierPayments(transfer: AccountTransfer, inOrder: AccountTransfer[]): number {
  return inOrder.filter((item) => item.dir === "IN" && item.other === transfer.other && Date.parse(item.at) < Date.parse(transfer.at)).length;
}

/** Minutes until at least 70% of a payment had left again, or null if it stayed longer. */
function minutesUntilGone(incoming: AccountTransfer, inOrder: AccountTransfer[]): number | null {
  if (incoming.amount < 1_000) return null;
  const start = Date.parse(incoming.at);
  let left = 0;
  for (const transfer of inOrder) {
    const minutes = (Date.parse(transfer.at) - start) / MINUTE;
    if (transfer.dir !== "OUT" || minutes < 0) continue;
    if (minutes > PASS_THROUGH_MINUTES) return null;
    left += transfer.amount;
    if (left >= incoming.amount * 0.7) return Math.round(minutes);
  }
  return null;
}

function outWithin(incoming: AccountTransfer, inOrder: AccountTransfer[], minutes: number): number {
  const start = Date.parse(incoming.at);
  return inOrder
    .filter((transfer) => transfer.dir === "OUT" && Date.parse(transfer.at) >= start && Date.parse(transfer.at) <= start + minutes * MINUTE)
    .reduce((total, transfer) => total + transfer.amount, 0);
}

/** People and shops that this account deals with again and again. */
function regularPartners(inOrder: AccountTransfer[]): string[] {
  const partners = new Map<string, { months: Set<string>; count: number; total: number; memos: Set<string> }>();
  for (const transfer of inOrder) {
    if (!transfer.other || transfer.other === "CASH") continue;
    const key = `${transfer.dir === "IN" ? "gets money from" : "pays"} ${transfer.other}`;
    const partner = partners.get(key) ?? { months: new Set(), count: 0, total: 0, memos: new Set() };
    partner.months.add(transfer.at.slice(0, 7));
    partner.count++;
    partner.total += transfer.amount;
    if (transfer.memo) partner.memos.add(transfer.memo);
    partners.set(key, partner);
  }
  return [...partners]
    .filter(([, partner]) => partner.months.size >= 3)
    .sort(([, a], [, b]) => b.total - a.total)
    .slice(0, 6)
    .map(([key, partner]) => `${key}: ${partner.count} times in ${partner.months.size} months, about ${Math.round(partner.total / partner.count)} Tk each${partner.memos.size ? `, notes: ${[...partner.memos].slice(0, 3).join(", ")}` : ""}`);
}

function usualFor(account: Account, library: ReadDocument[]): string | null {
  const table = library
    .filter((document) => document.issuer === account.bank && document.reading.usual_activity.length > 0)
    .toSorted((a, b) => b.effective.localeCompare(a.effective))[0];
  const row = table?.reading.usual_activity.find((item) => item.account_type.toUpperCase() === account.type.toUpperCase());
  return row ? `receives ${row.usual_received_in_a_month} in a month, largest payment ${row.usual_largest_payment} (${table!.id}, a guide and not proof)` : null;
}

function simChange(account: Account, now: Date): string {
  if (account.view === "LIMITED") return "this bank doesn't tell us";
  return account.sim_changed ? `${Math.round((now.getTime() - Date.parse(account.sim_changed)) / HOUR)} hours ago` : "never changed";
}

function sharesPhone(accountId: string, phone: string, others: Account[]): string[] {
  return others.filter((other) => other.view === "FULL" && other.account_id !== accountId && other.phone === phone).map((other) => other.account_id);
}

function sum(transfers: AccountTransfer[], dir: "IN" | "OUT"): number {
  return transfers.filter((transfer) => transfer.dir === dir).reduce((total, transfer) => total + transfer.amount, 0);
}

function average(values: number[]): number | null {
  return values.length ? Math.round(values.reduce((total, value) => total + value, 0) / values.length) : null;
}
