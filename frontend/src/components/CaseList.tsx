"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { useList, useRunQuery } from "@/lib/hooks";
import type { CaseSummary, Freeze } from "@/lib/types";
import { CaseTable } from "./CaseTable";
import { MoneyKey } from "./MoneyBar";
import { PageTitle } from "./PageTitle";
import { RunMenu } from "./RunMenu";
import { UrgentCases } from "./UrgentCases";
import { Button } from "./ui/Button";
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

/** Every word must be somewhere in the case, in any order. */
function matches({ label, title, banks }: CaseSummary, search: string): boolean {
  const text = [label, title, ...banks].join(" ").toLowerCase();
  return search.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

export function CaseList({ base }: { base: "/admin/cases" | "/bank/cases" }) {
  const run = useRunQuery();
  const query = useList<CaseSummary>(`/cases${run}`);
  // Only for the time left. The page works without them.
  const freezes = useList<Freeze>(`/freezes${run}`);
  const [filter, setFilter] = useState(filters[0]);
  const [search, setSearch] = useState("");
  const hrefOf = (id: number) => `${base}/${id}${run}`;

  function showAll() {
    setFilter(filters[0]);
    setSearch("");
  }

  return (
    <>
      <PageTitle title="Cases"><RunMenu /></PageTitle>
      <Loaded
        query={query}
        isEmpty={({ items }) => items.length === 0}
        empty="No cases yet. They appear here when a customer writes about stolen or frozen money."
      >
        {({ items }) => {
          const shown = items.filter((c) => filter.keeps(c) && matches(c, search.trim())).sort(byNeed);
          return (
            <>
              <UrgentCases key={`urgent${run}`} cases={items} freezes={freezes.data?.items ?? []} hrefOf={hrefOf} />
              <div className="flex flex-wrap gap-2">
                <div className="relative w-full flex-none xl:w-auto xl:flex-1">
                  <Search size={20} aria-hidden className="pointer-events-none absolute inset-y-0 left-3 my-auto text-muted" />
                  <input
                    type="search"
                    aria-label="Search cases"
                    placeholder="Search by case, title or bank"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="h-12 w-full rounded-control border border-field bg-surface pr-3 pl-11 placeholder:text-muted"
                  />
                </div>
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
              </div>
              <p role="status" className="sr-only">{shown.length} of {items.length} cases shown</p>
              {shown.length === 0 && (
                <div className="flex flex-col items-center gap-4">
                  <div className="w-full"><EmptyState>No case fits. Try another word or filter.</EmptyState></div>
                  <Button variant="secondary" onClick={showAll}>Show all cases</Button>
                </div>
              )}
              <div hidden={shown.length === 0} className="flex flex-col gap-4 [&[hidden]]:hidden">
                <MoneyKey />
                <CaseTable key={run} cases={items} shown={shown} hrefOf={hrefOf} />
              </div>
            </>
          );
        }}
      </Loaded>
    </>
  );
}
