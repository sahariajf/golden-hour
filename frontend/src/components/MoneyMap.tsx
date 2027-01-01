"use client";

import { useState } from "react";
import { formatTaka, formatTime } from "@/lib/format";
import { HIDDEN } from "@/lib/labels";
import { layoutMoney, NODE } from "@/lib/money-map";
import type { MapAccount, MapTransfer } from "@/lib/types";

const nameOf = (id: string) => (id === "CASH" ? "cash" : id);

export function MoneyMap({ accounts, transfers }: { accounts: MapAccount[]; transfers: MapTransfer[] }) {
  const { nodes, edges, width, height } = layoutMoney(accounts, transfers);
  // The first lines draw one after another. A line that comes later draws at once.
  const [firstOrder] = useState(() => new Map(edges.map((edge, order) => [edge.transfer.ref, order])));
  const frozen = new Set(accounts.filter((a) => a.frozen > 0).map((a) => a.id));
  const colourOf = ({ to }: MapTransfer) =>
    to === "CASH" ? "var(--color-lost)" : frozen.has(to) ? "var(--color-frozen-line)" : "var(--color-field)";

  return (
    <>
      <div className="overflow-x-auto pb-2" tabIndex={0} role="group" aria-label="Map of the money. Scroll sideways to see all of it.">
        <div className="relative" style={{ width, height }}>
          <svg width={width} height={height} className="absolute inset-0" aria-hidden>
            {edges.map((edge) => {
              const delay = (firstOrder.get(edge.transfer.ref) ?? 0) * 260;
              const { x, y, pointsLeft } = edge.end;
              const size = pointsLeft ? 12 : -12;
              return (
                <g key={edge.transfer.ref} style={{ color: colourOf(edge.transfer) }}>
                  <path
                    d={edge.path} pathLength={1} fill="none" stroke="currentColor" strokeWidth={edge.width}
                    className="draw" style={{ animationDelay: `${delay}ms` }}
                  />
                  <g className="appear" style={{ animationDelay: `${delay + 600}ms` }}>
                    <path d={`M${x} ${y}l${size} -9v18z`} fill="currentColor" />
                    <text
                      x={edge.label.x} y={edge.label.y} dy="0.35em" textAnchor="middle" fontSize="15" fontWeight="600"
                      fill="var(--color-ink)" stroke="var(--color-surface)" strokeWidth="5" paintOrder="stroke"
                    >
                      {formatTaka(edge.transfer.amount)}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>
          {nodes.map(({ account, x, y }) => (
            <div key={account.id} className="absolute" style={{ left: x, top: y, ...NODE }}><Account account={account} /></div>
          ))}
        </div>
      </div>
      <ol className="sr-only">
        {edges.map(({ transfer }) => (
          <li key={transfer.ref}>
            {formatTime(transfer.at)}: {formatTaka(transfer.amount)} from {nameOf(transfer.from)} to {nameOf(transfer.to)}
          </li>
        ))}
      </ol>
    </>
  );
}

function Account({ account }: { account: MapAccount }) {
  if (account.bank === "CASH") {
    return (
      <div className="flex h-full flex-col justify-center rounded-control border border-lost bg-lost-soft p-3 text-lost">
        <p className="font-semibold">Taken as cash</p>
        <p className="text-xl font-bold">{formatTaka(account.remaining)}</p>
      </div>
    );
  }
  return (
    <div className={`flex h-full flex-col rounded-control border bg-surface p-3 text-sm ${account.frozen ? "border-frozen-line" : "border-field"}`}>
      <p className="truncate text-base font-semibold">{account.bank} {account.id}</p>
      {account.isVictim && <p className="font-semibold">Victim</p>}
      <p className="line-clamp-2 leading-snug text-muted">{account.owner ?? HIDDEN}</p>
      <p className="mt-auto text-muted">Still there: {formatTaka(account.remaining)}</p>
      {account.frozen > 0 && (
        <p className="-mx-1 rounded bg-frozen-soft px-1 font-semibold text-frozen">Frozen: {formatTaka(account.frozen)}</p>
      )}
    </div>
  );
}
