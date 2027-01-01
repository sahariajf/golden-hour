import type { MapAccount, MapTransfer } from "./types";

export const NODE = { width: 172, height: 152 };
const GAP_X = 92;
const GAP_Y = 24;
const LANE = 28;
const EDGE = 8;

export interface PlacedAccount { account: MapAccount; x: number; y: number }
export interface PlacedTransfer {
  transfer: MapTransfer;
  path: string;
  width: number;
  label: { x: number; y: number };
  end: { x: number; y: number; pointsLeft: boolean };
}

/** Columns by distance from the victim. Cash is always the last column. */
export function layoutMoney(accounts: MapAccount[], transfers: MapTransfer[]) {
  const columnOf = findColumns(accounts, transfers);
  const columns: MapAccount[][] = [];
  for (const account of accounts) (columns[columnOf.get(account.id)!] ??= []).push(account);
  const filled = columns.filter(Boolean);

  const tallest = Math.max(1, ...filled.map((column) => column.length));
  const body = tallest * (NODE.height + GAP_Y) - GAP_Y;
  const placed = new Map<string, PlacedAccount & { column: number }>();
  filled.forEach((column, c) => {
    const top = (body - (column.length * (NODE.height + GAP_Y) - GAP_Y)) / 2;
    column.forEach((account, row) => {
      placed.set(account.id, { account, column: c, x: EDGE + c * (NODE.width + GAP_X), y: EDGE + top + row * (NODE.height + GAP_Y) });
    });
  });

  const inOrder = transfers
    .filter((t) => placed.has(t.from) && placed.has(t.to))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const largest = Math.max(1, ...inOrder.map((t) => t.amount));
  const portOf = spreadPorts(inOrder);
  let lanes = 0;

  const edges = inOrder.map((transfer): PlacedTransfer => {
    const from = placed.get(transfer.from)!;
    const to = placed.get(transfer.to)!;
    const distance = to.column - from.column;
    const x0 = from.x + NODE.width;
    const y0 = from.y + portOf(transfer, "from") * NODE.height;
    const y1 = to.y + portOf(transfer, "to") * NODE.height;
    const width = 2 + (transfer.amount / largest) * 10;

    if (distance === 1) {
      const middle = (x0 + to.x) / 2;
      return {
        transfer, width,
        path: `M${x0} ${y0}C${middle} ${y0} ${middle} ${y1} ${to.x} ${y1}`,
        label: { x: middle, y: (y0 + y1) / 2 - aboveLine(width) },
        end: { x: to.x, y: y1, pointsLeft: false },
      };
    }

    // It would cross other accounts, so it takes its own lane below all of them.
    const lane = EDGE + body + LANE * (lanes++ + 1);
    const forward = distance > 1;
    const endX = forward ? to.x : to.x + NODE.width;
    const down = x0 + GAP_X / 2;
    const up = forward ? endX - GAP_X / 2 : endX + GAP_X / 2;
    const path =
      `M${x0} ${y0}C${down} ${y0} ${x0} ${lane} ${down} ${lane}` +
      `L${up} ${lane}C${endX} ${lane} ${up} ${y1} ${endX} ${y1}`;
    return { transfer, width, path, label: { x: (down + up) / 2, y: lane - aboveLine(width) }, end: { x: endX, y: y1, pointsLeft: !forward } };
  });

  return {
    nodes: [...placed.values()],
    edges,
    width: 2 * EDGE + filled.length * (NODE.width + GAP_X) - (edges.some((e) => e.end.pointsLeft) ? 0 : GAP_X),
    height: 2 * EDGE + body + (lanes ? LANE * (lanes + 0.5) : 0),
  };
}

/** The amount stands over its line, not on it. */
const aboveLine = (width: number) => width / 2 + 11;

function findColumns(accounts: MapAccount[], transfers: MapTransfer[]): Map<string, number> {
  const columns = new Map<string, number>();
  const spreadFrom = (ids: string[]) => {
    ids.forEach((id) => columns.set(id, 0));
    const queue = [...ids];
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      for (const { from, to } of transfers) {
        if (from !== id || to === "CASH" || columns.has(to)) continue;
        columns.set(to, columns.get(id)! + 1);
        queue.push(to);
      }
    }
  };

  spreadFrom(accounts.filter((a) => a.isVictim).map((a) => a.id));
  // An account we can't connect to the victim starts its own row.
  for (const { id } of accounts) if (id !== "CASH" && !columns.has(id)) spreadFrom([id]);
  columns.set("CASH", Math.max(-1, ...columns.values()) + 1);
  return columns;
}

/** Shares the side of an account between its transfers. Answers a part of its height, from 0 to 1. */
function spreadPorts(transfers: MapTransfer[]) {
  return (transfer: MapTransfer, side: "from" | "to") => {
    const same = transfers.filter((t) => t[side] === transfer[side]);
    return (same.indexOf(transfer) + 1) / (same.length + 1);
  };
}
