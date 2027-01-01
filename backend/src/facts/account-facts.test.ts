import assert from "node:assert/strict";
import { test } from "node:test";
import type { AccountTransfer, FullAccount } from "../city/types.ts";
import { accountFacts } from "./account-facts.ts";

const now = new Date("2027-01-01T23:30:00+06:00");
const account: FullAccount = {
  account_id: "A", bank: "BCB", view: "FULL", type: "PERSONAL", opened: "2024-01-01", customer_id: "C", owner: "X", phone: "1", sim_changed: null, balance: 0, freezes: [],
  monthly: [{ month: "2027-01", in: 30_000, out: 29_000, count: 4 }, { month: "2026-12", in: 5_000, out: 5_000, count: 2 }],
};
const move = (ref: string, at: string, dir: "IN" | "OUT", amount: number, other: string): AccountTransfer => ({ ref, at, dir, amount, other, other_bank: other === "CASH" ? "CASH" : "BCB", memo: "" });

test("sees money that comes from strangers and leaves as cash", () => {
  const transfers = [
    move("1", "2027-01-01T22:00:00+06:00", "IN", 10_000, "P"),
    move("2", "2027-01-01T22:20:00+06:00", "OUT", 9_400, "CASH"),
    move("3", "2027-01-01T22:40:00+06:00", "IN", 20_000, "Q"),
    move("4", "2027-01-01T23:10:00+06:00", "OUT", 19_000, "CASH"),
  ];
  const facts = accountFacts({ account, transfers, arrivals: [{ ref: "3", at: transfers[2]!.at, amount: 20_000 }], now, library: [] });
  assert.equal(facts.tonight.payers_for_the_first_time, 2);
  assert.equal(facts.tonight.times_money_came_in_and_most_left_soon, 2);
  assert.equal(facts.tonight.taken_as_cash, 28_400);
  assert.equal(facts.stolen_money_that_came[0]?.minutes_until_most_of_it_left, 30);
  assert.equal(facts.stolen_money_that_came[0]?.part_still_there, "5%");
  assert.match(facts.this_month_in_compared_with_average, /^6.0 times/);
});

test("sees a payer who has paid for months", () => {
  const transfers = ["2026-10", "2026-11", "2026-12"].map((month, i) => move(`${i}`, `${month}-05T10:00:00+06:00`, "IN", 8_000, "Parent"));
  transfers.push(move("9", "2027-01-01T20:00:00+06:00", "IN", 8_000, "Parent"));
  const facts = accountFacts({ account, transfers, arrivals: [{ ref: "9", at: transfers[3]!.at, amount: 8_000 }], now, library: [] });
  assert.equal(facts.stolen_money_that_came[0]?.sender_had_paid_before, 3);
  assert.equal(facts.tonight.payers_known_before, 1);
  assert.match(facts.regular_partners[0] ?? "", /^gets money from Parent: 4 times in 4 months/);
});
