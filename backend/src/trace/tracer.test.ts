import assert from "node:assert/strict";
import { test } from "node:test";
import type { AccountTransfer, Transfer } from "../city/types.ts";
import { traceMoney, type TransferSource } from "./tracer.ts";

const at = (minute: number) => `2027-01-01T23:${String(minute).padStart(2, "0")}:00+06:00`;

function pay(ref: string, minute: number, from: string, to: string, amount: number): Transfer {
  const bankOf = (account: string) => (account === "CASH" ? "CASH" : account.slice(0, 2));
  return { ref, at: at(minute), amount, memo: "", from_account: from, from_bank: bankOf(from), to_account: to, to_bank: bankOf(to) };
}

function cityWith(transfers: Transfer[]): TransferSource {
  return {
    async transfer(ref) {
      const found = transfers.find((transfer) => transfer.ref === ref);
      if (!found) throw new Error(`No transfer ${ref}`);
      return found;
    },
    async accountTransfers(id, from) {
      return transfers
        .filter((t) => (t.from_account === id || t.to_account === id) && (!from || Date.parse(t.at) >= Date.parse(from)))
        .map((t): AccountTransfer => {
          const dir = t.to_account === id ? "IN" : "OUT";
          return { ref: t.ref, at: t.at, dir, amount: t.amount, other_bank: dir === "IN" ? t.from_bank : t.to_bank };
        })
        .reverse();
    },
  };
}

const remaining = (trace: Awaited<ReturnType<typeof traceMoney>>) =>
  Object.fromEntries(trace.accounts.map((account) => [account.accountId, account.remaining]));

test("money that stays is all in the first account", async () => {
  const trace = await traceMoney(cityWith([pay("T1", 1, "V", "A", 500)]), ["T1"]);
  assert.deepEqual(remaining(trace), { A: 500 });
});

test("follows money that is split over two accounts and partly taken as cash", async () => {
  const city = cityWith([
    pay("T1", 1, "V", "A", 85_000),
    pay("T2", 4, "A", "B", 50_000),
    pay("T3", 5, "A", "C", 30_000),
    pay("T4", 9, "C", "CASH", 10_000),
  ]);
  const trace = await traceMoney(city, ["T1"]);
  assert.deepEqual(remaining(trace), { A: 5_000, B: 50_000, C: 20_000 });
  assert.equal(trace.takenAsCash, 10_000);
  assert.deepEqual(trace.accounts.find((account) => account.accountId === "B")?.arrivals.map((a) => a.ref), ["T2"]);
});

test("never counts more than the stolen amount when other money leaves too", async () => {
  const city = cityWith([pay("T1", 1, "V", "A", 1_000), pay("T2", 2, "A", "B", 4_000)]);
  const trace = await traceMoney(city, ["T1"]);
  assert.deepEqual(remaining(trace), { A: 0, B: 1_000 });
});

test("ignores money that left before the stolen money arrived", async () => {
  const city = cityWith([pay("T0", 1, "A", "B", 700), pay("T1", 2, "V", "A", 1_000)]);
  assert.deepEqual(remaining(await traceMoney(city, ["T1"])), { A: 1_000 });
});

test("adds up two parts that meet again in one account", async () => {
  const city = cityWith([
    pay("T1", 1, "V", "A", 900),
    pay("T2", 2, "A", "B", 400),
    pay("T3", 3, "A", "C", 500),
    pay("T4", 4, "B", "D", 400),
    pay("T5", 5, "C", "D", 500),
    pay("T6", 6, "D", "E", 600),
  ]);
  const trace = await traceMoney(city, ["T1"]);
  assert.deepEqual(remaining(trace), { A: 0, B: 0, C: 0, D: 300, E: 600 });
});

test("follows money that comes back to an account", async () => {
  const city = cityWith([pay("T1", 1, "V", "A", 100), pay("T2", 2, "A", "B", 100), pay("T3", 3, "B", "A", 100)]);
  const trace = await traceMoney(city, ["T1"]);
  assert.deepEqual(remaining(trace), { A: 100, B: 0 });
});

test("leaves out a small ordinary payment, but not many small ones together", async () => {
  const one = cityWith([pay("T1", 1, "V", "A", 18_500), pay("T2", 9, "A", "Shop", 720)]);
  assert.deepEqual(remaining(await traceMoney(one, ["T1"])), { A: 18_500 });
  const parts = [2, 3, 4, 5, 6].map((minute) => pay(`P${minute}`, minute, "A", `B${minute}`, 400));
  const many = await traceMoney(cityWith([pay("T1", 1, "V", "A", 10_000), ...parts]), ["T1"]);
  assert.equal(many.accounts.find((account) => account.accountId === "A")?.remaining, 8_000);
});

test("always follows cash, however small", async () => {
  const trace = await traceMoney(cityWith([pay("T1", 1, "V", "A", 10_000), pay("T2", 2, "A", "CASH", 300)]), ["T1"]);
  assert.equal(trace.takenAsCash, 300);
});

test("doesn't follow what an honest account pays", async () => {
  const city = cityWith([pay("T1", 1, "V", "Shop", 5_000), pay("T2", 2, "Shop", "Supplier", 5_000)]);
  assert.deepEqual(remaining(await traceMoney(city, ["T1"], { honest: new Set(["Shop"]), locks: new Map(), others: new Map() })), { Shop: 5_000 });
});

test("frozen money can't leave, so later withdrawals are the account's own money", async () => {
  const city = cityWith([pay("T1", 1, "V", "A", 10_000), pay("T2", 20, "A", "CASH", 4_000)]);
  const known = { honest: new Set<string>(), locks: new Map([["A", [{ since: at(10), amount: 10_000 }]]]), others: new Map() };
  const trace = await traceMoney(city, ["T1"], known);
  assert.deepEqual(remaining(trace), { A: 10_000 });
  assert.equal(trace.takenAsCash, 0);
});

test("with two victims in one account, the money that came first leaves first", async () => {
  const city = cityWith([pay("T1", 1, "V", "A", 10_000), pay("T2", 2, "W", "A", 20_000), pay("T3", 3, "A", "CASH", 15_000)]);
  const first = await traceMoney(city, ["T1"], { honest: new Set(), locks: new Map(), others: new Map([["A", [{ ref: "T2", at: at(2), amount: 20_000 }]]]) });
  const second = await traceMoney(city, ["T2"], { honest: new Set(), locks: new Map(), others: new Map([["A", [{ ref: "T1", at: at(1), amount: 10_000 }]]]) });
  assert.deepEqual([remaining(first), first.takenAsCash], [{ A: 0 }, 10_000]);
  assert.deepEqual([remaining(second), second.takenAsCash], [{ A: 15_000 }, 5_000]);
});
