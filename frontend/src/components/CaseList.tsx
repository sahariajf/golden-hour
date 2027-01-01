"use client";

import { useState } from "react";
import { useList, useRunQuery } from "@/lib/hooks";
import type { CaseSummary } from "@/lib/types";
import { CaseTable } from "./CaseTable";
import { PageTitle } from "./PageTitle";
import { RunMenu } from "./RunMenu";
import { EmptyState } from "./ui/EmptyState";
import { Loaded } from "./ui/Loaded";

const isUnsure = (c: CaseSummary) => c.confidence === "UNSURE" || c.unsure.length > 0;

const filters: { text: string; keeps: (c: CaseSummary) => boolean }[] = [
  { text: "All", keeps: () => true },
  { text: "Urgent", keeps: (c) => c.urgent !== null },
  { text: "Unsure", keeps: isUnsure },
  { text: "Open", keeps: (c) => c.state !== "CLOSED" },
  { text: "Closed", keeps: (c) => c.state === "CLOSED" },
];

const rank = (c: CaseSummary) => (c.urgent ? 0 : isUnsure(c) ? 1 : 2);

/** Urgent, then unsure, then newest. */
const byNeed = (a: CaseSummary, b: CaseSummary) =>
  rank(a) - rank(b) || Date.parse(b.openedAt) - Date.parse(a.openedAt) || b.id - a.id;

export function CaseList({ base }: { base: "/admin/cases" | "/bank/cases" }) {
  const run = useRunQuery();
  const query = useList<CaseSummary>(`/cases${run}`);
  const [filter, setFilter] = useState(filters[0]);

  return (
    <>
      <PageTitle title="Cases"><RunMenu /></PageTitle>
      <Loaded
        query={query}
        isEmpty={({ items }) => items.length === 0}
        empty="No cases yet. They appear here when a customer writes about stolen or frozen money."
      >
        {({ items }) => {
          const shown = items.filter(filter.keeps).sort(byNeed);
          return (
            <>
              <div role="group" aria-label="Filter" className="flex flex-wrap gap-2">
                {filters.map((option) => (
                  <button
                    key={option.text}
                    type="button"
                    aria-pressed={option === filter}
                    onClick={() => setFilter(option)}
                    className="h-12 cursor-pointer rounded-control border border-field bg-surface px-4 font-medium hover:bg-page aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-white"
                  >
                    {option.text} ({items.filter(option.keeps).length})
                  </button>
                ))}
              </div>
              {shown.length === 0 && <EmptyState>No case fits this filter.</EmptyState>}
              <div hidden={shown.length === 0}>
                <CaseTable key={run} cases={items} shown={shown} hrefOf={(id) => `${base}/${id}${run}`} />
              </div>
            </>
          );
        }}
      </Loaded>
    </>
  );
}
