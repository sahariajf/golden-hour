"use client";

import Link from "next/link";
import { formatTime, formatUsd } from "@/lib/format";
import { useArrivals } from "@/lib/hooks";
import { HOW_SURE, statusOf } from "@/lib/labels";
import type { CaseSummary } from "@/lib/types";
import { MoneyBar } from "./MoneyBar";
import { Badge } from "./ui/Badge";
import { Cell, rowClass, Table } from "./ui/Table";

const head = ["Case", "Result", "Money", "Banks", "LLM cost"];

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
          <Cell middle className="md:w-[32%]">
            <div className="min-w-0">
              <Link href={hrefOf(item.id)} className="font-medium wrap-break-word text-primary hover:underline">
                {item.label}: {item.title}
              </Link>
              <p className="text-sm text-muted">{formatTime(item.openedAt)}</p>
            </div>
          </Cell>
          <Cell middle label="Result"><Result item={item} /></Cell>
          <Cell middle label="Money"><MoneyBar item={item} /></Cell>
          <Cell middle label="Banks">{item.banks.join(", ")}</Cell>
          <Cell middle label="LLM cost">{formatUsd(item.llmCostUsd)}</Cell>
        </tr>
      ))}
    </Table>
  );
}

function Result({ item }: { item: CaseSummary }) {
  const status = statusOf(item);
  return (
    <div className="flex flex-col items-end gap-1 md:min-w-32 md:items-start xl:whitespace-nowrap">
      {item.urgent && <Badge tone="urgent">Urgent</Badge>}
      <Badge tone={status.tone}>{status.text}</Badge>
      {item.confidence && (
        <span className={`text-sm ${item.confidence === "UNSURE" ? "font-medium text-unsure" : "text-muted"}`}>{HOW_SURE[item.confidence]}</span>
      )}
    </div>
  );
}
