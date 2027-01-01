"use client";

import { Play, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatTaka, formatTime } from "@/lib/format";
import { HIDDEN } from "@/lib/labels";
import { layoutMoney, NODE } from "@/lib/money-map";
import type { MapAccount, MapTransfer } from "@/lib/types";
import { Button } from "./ui/Button";

const STEP_MS = 1800;

export function MoneyMap({ accounts, transfers }: { accounts: MapAccount[]; transfers: MapTransfer[] }) {
  const { nodes, edges, width, height } = layoutMoney(accounts, transfers);
  // The first lines draw one after another. A line that comes later draws at once.
  const [firstOrder] = useState(() => new Map(edges.map((edge, order) => [edge.transfer.ref, order])));
  const [replays, setReplays] = useState(0);
  // While the story plays: the transfer it tells now. Null shows everything.
  const [current, setCurrent] = useState<number | null>(null);

  useEffect(() => {
    if (current === null) return;
    const timer = setTimeout(() => setCurrent(current + 1 < edges.length ? current + 1 : null), STEP_MS);
    return () => clearTimeout(timer);
  }, [current, edges.length]);

  // The map is often wider than the screen, so it follows the money.
  const scroller = useRef<HTMLDivElement>(null);
  const goal = nodes.find(({ account }) => current !== null && account.id === edges[current]?.transfer.to)?.x;
  useEffect(() => {
    const box = scroller.current;
    if (!box || goal === undefined) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollTo({ left: goal + NODE.width / 2 - box.clientWidth / 2, behavior: calm ? "auto" : "smooth" });
  }, [goal]);

  const shown = current === null ? edges : edges.slice(0, current + 1);
  const reached = new Set(shown.flatMap(({ transfer }) => [transfer.from, transfer.to]));
  const told = current === null ? undefined : edges[current]?.transfer;

  const byId = new Map(accounts.map((a) => [a.id, a]));
  const nameOf = (id: string) => {
    const account = byId.get(id);
    if (!account || account.bank === "CASH") return "cash";
    return `${account.isVictim ? "the victim's account" : "account"} ${id} at ${account.bank}`;
  };
  const tell = ({ at, amount, from, to }: MapTransfer) =>
    to === "CASH"
      ? `${formatTime(at)}: ${formatTaka(amount)} was taken out as cash from ${nameOf(from)}`
      : `${formatTime(at)}: ${formatTaka(amount)} moved from ${nameOf(from)} to ${nameOf(to)}`;

  const colourOf = ({ to }: MapTransfer) =>
    to === "CASH" ? "var(--color-lost)" : byId.get(to)?.frozen ? "var(--color-frozen-line)" : "var(--color-field)";

  function toggle() {
    if (current !== null) return setCurrent(null);
    setReplays(replays + 1);
    setCurrent(0);
  }

  return (
    <>
      {edges.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-4">
          <Button variant="secondary" onClick={toggle}>
            {current === null ? <Play size={20} aria-hidden /> : <Square size={20} aria-hidden />}
            {current === null ? "Play what happened" : "Stop"}
          </Button>
          <p aria-live="polite" className="min-w-0 flex-1 basis-64 font-medium">{told && tell(told)}</p>
        </div>
      )}
      <div ref={scroller} className="overflow-x-auto pb-2" tabIndex={0} role="group" aria-label="Map of the money. Scroll sideways to see all of it.">
        <div className="relative" style={{ width, height }}>
          <svg width={width} height={height} className="absolute inset-0" aria-hidden>
            {shown.map((edge) => {
              const delay = replays > 0 ? 0 : (firstOrder.get(edge.transfer.ref) ?? 0) * 260;
              const { x, y, pointsLeft } = edge.end;
              const size = pointsLeft ? 12 : -12;
              return (
                <g key={`${replays}-${edge.transfer.ref}`} style={{ color: colourOf(edge.transfer) }}>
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
            <div
              key={account.id}
              className={`absolute transition-opacity duration-500 ${current === null || reached.has(account.id) ? "" : "opacity-20"}`}
              style={{ left: x, top: y, ...NODE }}
            >
              <Account account={account} />
            </div>
          ))}
        </div>
      </div>
      <ol className="sr-only">{edges.map(({ transfer }) => <li key={transfer.ref}>{tell(transfer)}</li>)}</ol>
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
