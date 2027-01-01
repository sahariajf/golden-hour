import type { AccountTransfer } from "../city/types.ts";

/** Stolen money that reached an account with one transfer. */
export interface Arrival {
  ref: string;
  at: string;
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

/**
 * Follows stolen money through one account.
 * We assume that money leaving after a theft is stolen money first, until all of it has left.
 */
export function followThroughAccount(arrivals: Arrival[], transfers: AccountTransfer[]): AccountLedger {
  const stolenIn = new Map(arrivals.map((arrival) => [arrival.ref, arrival.amount]));
  const ledger: AccountLedger = { received: 0, remaining: 0, out: [] };
  for (const transfer of inTimeOrder(transfers)) {
    if (transfer.dir === "IN") {
      const amount = stolenIn.get(transfer.ref) ?? 0;
      ledger.received += amount;
      ledger.remaining += amount;
    } else if (ledger.remaining > 0) {
      const amount = Math.min(transfer.amount, ledger.remaining);
      ledger.remaining -= amount;
      ledger.out.push({ transfer, amount });
    }
  }
  return ledger;
}

/** The bank lists transfers newest first. In the same minute, money comes in before it goes out. */
function inTimeOrder(transfers: AccountTransfer[]): AccountTransfer[] {
  return transfers.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.dir === b.dir ? 0 : a.dir === "IN" ? -1 : 1));
}
