import type { AccountTransfer, Transfer } from "../city/types.ts";
import { followThroughAccount, type Arrival, type Lock } from "./ledger.ts";

/** The look-ups that tracing needs. CityRun has them, and tests can give their own. */
export interface TransferSource {
  transfer(ref: string): Promise<Transfer>;
  accountTransfers(id: string, from?: string): Promise<AccountTransfer[]>;
}

export interface TracedAccount {
  accountId: string;
  bank: string;
  received: number;
  remaining: number;
  /** Transfers that brought stolen money here. These are the trace that a bank asks for. */
  arrivals: Arrival[];
}

export interface TrailStep {
  ref: string;
  at: string;
  from: string;
  to: string;
  toBank: string;
  stolenAmount: number;
}

export interface Trace {
  stolen: number;
  accounts: TracedAccount[];
  trail: TrailStep[];
  takenAsCash: number;
}

/** What we already know about the accounts on the way. */
export interface Known {
  /** Accounts that we judged honest. The trace stops there. */
  honest: ReadonlySet<string>;
  /** Stolen money that is already frozen, by account. */
  locks: ReadonlyMap<string, Lock[]>;
  /** Stolen money of other cases that came into the same accounts. */
  others: ReadonlyMap<string, Arrival[]>;
}

const NOTHING_KNOWN: Known = { honest: new Set(), locks: new Map(), others: new Map() };
const MAX_ROUNDS = 12;

/**
 * Follows stolen money from the first transfers to every account it reached. Uses bank records only, no AI.
 * It stops at honest accounts: what an honest shop pays its suppliers is not stolen money (City Notice 3).
 */
export async function traceMoney(source: TransferSource, stolenRefs: string[], known: Known = NOTHING_KNOWN): Promise<Trace> {
  const first = await Promise.all([...new Set(stolenRefs)].map((ref) => source.transfer(ref)));
  const trail = new Map(first.map((transfer) => [transfer.ref, toTrailStep(transfer, transfer.amount)]));
  const look = onlyOnce(source);

  let accounts: TracedAccount[] = [];
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const before = sumOf([...trail.values()]);
    const sizeBefore = trail.size;
    accounts = await Promise.all(
      groupByReceiver([...trail.values()]).map((arrivals) => followAccount(look, arrivals, trail, known)),
    );
    if (trail.size === sizeBefore && sumOf([...trail.values()]) === before) break;
  }

  const steps = [...trail.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return {
    stolen: first.reduce((sum, transfer) => sum + transfer.amount, 0),
    accounts,
    trail: steps,
    takenAsCash: sumOf(steps.filter((step) => step.to === "CASH")),
  };
}

async function followAccount(source: TransferSource, arrivals: TrailStep[], trail: Map<string, TrailStep>, known: Known): Promise<TracedAccount> {
  const { to, toBank } = arrivals[0]!;
  const others = known.others.get(to) ?? [];
  const since = [...arrivals, ...others].map((item) => item.at).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  const asArrivals = arrivals.map((step) => ({ ref: step.ref, at: step.at, amount: step.stolenAmount }));
  if (known.honest.has(to)) {
    const received = asArrivals.reduce((sum, arrival) => sum + arrival.amount, 0);
    return { accountId: to, bank: toBank, received, remaining: received, arrivals: asArrivals };
  }
  const ledger = followThroughAccount(asArrivals, await source.accountTransfers(to, since), known.locks.get(to), others);
  await Promise.all(
    ledger.out.map(async ({ transfer, amount }) => {
      // An unconnected bank hides the receiver in its list, but the transfer itself names it.
      const full = await source.transfer(transfer.ref);
      trail.set(transfer.ref, toTrailStep(full, amount));
    }),
  );
  return { accountId: to, bank: toBank, received: ledger.received, remaining: ledger.remaining, arrivals: asArrivals };
}

function groupByReceiver(steps: TrailStep[]): TrailStep[][] {
  return Object.values(Object.groupBy(steps.filter((step) => step.to !== "CASH"), (step) => step.to)).filter((group) => group !== undefined);
}

function toTrailStep(transfer: Transfer, stolenAmount: number): TrailStep {
  return {
    ref: transfer.ref,
    at: transfer.at,
    from: transfer.from_account,
    to: transfer.to_account,
    toBank: transfer.to_bank,
    stolenAmount,
  };
}

function sumOf(steps: TrailStep[]): number {
  return steps.reduce((sum, step) => sum + step.stolenAmount, 0);
}

/** Each record is looked up once in a trace, however many rounds it takes. */
function onlyOnce(source: TransferSource): TransferSource {
  const transfers = new Map<string, Promise<Transfer>>();
  const lists = new Map<string, Promise<AccountTransfer[]>>();
  return {
    transfer: (ref) => remember(transfers, ref, () => source.transfer(ref)),
    accountTransfers: (id, from) => remember(lists, `${id} ${from}`, () => source.accountTransfers(id, from)),
  };
}

function remember<T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
  const value = cache.get(key) ?? load();
  cache.set(key, value);
  return value;
}
