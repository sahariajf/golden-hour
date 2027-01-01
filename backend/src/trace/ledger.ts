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
 * A few small payments are left out, so that we don't chase ordinary shops and friends.
 */
export function followThroughAccount(arrivals: Arrival[], transfers: AccountTransfer[], locks: Lock[] = []): AccountLedger {
  const stolenIn = new Map(arrivals.map((arrival) => [arrival.ref, arrival.amount]));
  const ordinary = ordinaryPayments(arrivals, transfers);
  const ledger: AccountLedger = { received: 0, remaining: 0, out: [] };
  for (const transfer of inTimeOrder(transfers)) {
    if (transfer.dir === "IN") {
      const amount = stolenIn.get(transfer.ref) ?? 0;
      ledger.received += amount;
      ledger.remaining += amount;
    } else if (!ordinary.has(transfer.ref)) {
      const locked = locks.filter((lock) => Date.parse(lock.since) <= Date.parse(transfer.at)).reduce((sum, lock) => sum + lock.amount, 0);
      const amount = Math.min(transfer.amount, ledger.remaining - locked);
      if (amount <= 0) continue;
      ledger.remaining -= amount;
      ledger.out.push({ transfer, amount });
    }
  }
  return ledger;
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
