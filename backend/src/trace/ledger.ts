import type { AccountTransfer } from "../city/types.ts";

/** Stolen money that reached an account with one transfer. */
export interface Arrival {
  ref: string;
  at: string;
  amount: number;
}

/** Money that a bank froze. It can't leave the account from then on. */
export interface Lock {
  since: string;
  amount: number;
}

export interface StolenOut {
  transfer: AccountTransfer;
  amount: number;
}

export interface AccountLedger {
  /** Stolen money that reached the account. */
  received: number;
  /** Stolen money that is still there. */
  remaining: number;
  /** Transfers that took stolen money away, with the stolen part of each. */
  out: StolenOut[];
}

/** A payment below this part of the stolen money is ordinary spending, such as a mobile top-up. */
const SMALL_PART = 0.05;
/** If small payments together carry away more than this part, the money is being split up, and they count. */
const SMALL_PARTS_TOGETHER = 0.15;

/**
 * Follows stolen money through one account.
 * We assume that money leaving after a theft is stolen money first, until all of it has left.
 * With several victims in one account, the money that came first leaves first, so no Taka is counted twice.
 * A few small payments are left out, so that we don't chase ordinary shops and friends.
 */
export function followThroughAccount(arrivals: Arrival[], transfers: AccountTransfer[], locks: Lock[] = [], others: Arrival[] = []): AccountLedger {
  const mine = new Map(arrivals.map((arrival) => [arrival.ref, arrival.amount]));
  const theirs = new Map(others.filter((arrival) => !mine.has(arrival.ref)).map((arrival) => [arrival.ref, arrival.amount]));
  const ordinary = ordinaryPayments([...arrivals, ...others], transfers);
  /** Stolen money in the account, in the order it came. What came first leaves first. */
  const parts: { amount: number; isMine: boolean }[] = [];
  const ledger: AccountLedger = { received: 0, remaining: 0, out: [] };
  for (const transfer of inTimeOrder(transfers)) {
    if (transfer.dir === "IN") {
      const amount = mine.get(transfer.ref) ?? 0;
      ledger.received += amount;
      if (amount > 0) parts.push({ amount, isMine: true });
      const other = theirs.get(transfer.ref) ?? 0;
      if (other > 0) parts.push({ amount: other, isMine: false });
    } else if (!ordinary.has(transfer.ref)) {
      const locked = locks.filter((lock) => Date.parse(lock.since) <= Date.parse(transfer.at)).reduce((sum, lock) => sum + lock.amount, 0);
      const stolen = parts.reduce((sum, part) => sum + part.amount, 0);
      const amount = takeMine(parts, Math.min(transfer.amount, stolen - locked));
      if (amount > 0) ledger.out.push({ transfer, amount });
    }
  }
  ledger.remaining = parts.filter((part) => part.isMine).reduce((sum, part) => sum + part.amount, 0);
  return ledger;
}

/** Takes an amount out of the oldest parts, and tells how much of it belonged to our own case. */
function takeMine(parts: { amount: number; isMine: boolean }[], amount: number): number {
  let left = amount;
  let mine = 0;
  for (const part of parts) {
    if (left <= 0) break;
    const taken = Math.min(part.amount, left);
    part.amount -= taken;
    left -= taken;
    if (part.isMine) mine += taken;
  }
  return mine;
}

function ordinaryPayments(arrivals: Arrival[], transfers: AccountTransfer[]): Set<string> {
  const stolen = arrivals.reduce((sum, arrival) => sum + arrival.amount, 0);
  const firstArrival = Math.min(...arrivals.map((arrival) => Date.parse(arrival.at)));
  const small = transfers.filter(
    (transfer) =>
      transfer.dir === "OUT" && transfer.other_bank !== "CASH" && Date.parse(transfer.at) >= firstArrival && transfer.amount < stolen * SMALL_PART,
  );
  const together = small.reduce((sum, transfer) => sum + transfer.amount, 0);
  return new Set(together > stolen * SMALL_PARTS_TOGETHER ? [] : small.map((transfer) => transfer.ref));
}

/** The bank lists transfers newest first. In the same minute, money comes in before it goes out. */
function inTimeOrder(transfers: AccountTransfer[]): AccountTransfer[] {
  return transfers.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.dir === b.dir ? 0 : a.dir === "IN" ? -1 : 1));
}
