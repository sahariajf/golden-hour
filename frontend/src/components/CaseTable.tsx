"use client";

import Link from "next/link";
import { formatTaka, formatTime, formatUsd } from "@/lib/format";
import { useArrivals } from "@/lib/hooks";
import type { CaseSummary } from "@/lib/types";
import { CaseBadges } from "./CaseBadges";
import { Cell, rowClass, Table } from "./ui/Table";

const head = ["Case", "Banks", "Stolen", "Frozen", "Taken as cash", "LLM cost", "Opened"];

type Props = { cases: CaseSummary[]; shown: CaseSummary[]; hrefOf: (id: number) => string };

/** `cases` are all of them, so that a filter doesn't make an old case look new. */
export function CaseTable({ cases, shown, hrefOf }: Props) {
  const urgent = useArrivals(cases.filter((c) => c.urgent).map((c) => c.id));

  return (
    <Table caption="Cases" head={head}>
      {shown.map((item) => (
        <tr
          key={item.id}
          className={`${rowClass} ${item.urgent && urgent.isNew(item.id) ? "turn-urgent" : ""}`}
          onAnimationEnd={({ animationName }) => animationName === "turn-urgent" && urgent.markSeen(item.id)}
        >
          <Cell className="md:w-[40%]">
            <div className="flex flex-col gap-2">
              <Link href={hrefOf(item.id)} className="font-medium text-primary hover:underline">
                {item.label}: {item.title}
              </Link>
              <CaseBadges item={item} />
            </div>
          </Cell>
          <Cell label="Banks">{item.banks.join(", ")}</Cell>
          <Cell label="Stolen">{formatTaka(item.stolen)}</Cell>
          <Cell label="Frozen"><span className="font-medium text-frozen">{formatTaka(item.frozen)}</span></Cell>
          <Cell label="Taken as cash">
            <span className={item.takenAsCash ? "font-medium text-lost" : ""}>{formatTaka(item.takenAsCash)}</span>
          </Cell>
          <Cell label="LLM cost">{formatUsd(item.llmCostUsd)}</Cell>
          <Cell label="Opened"><span className="whitespace-nowrap">{formatTime(item.openedAt)}</span></Cell>
        </tr>
      ))}
    </Table>
  );
}
