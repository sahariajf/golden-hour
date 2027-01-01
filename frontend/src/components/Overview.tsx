"use client";

import Link from "next/link";
import { formatTaka, formatTime, formatUsd } from "@/lib/format";
import { useApi, useList, useRunQuery } from "@/lib/hooks";
import { addUpMoney, frozenByBank } from "@/lib/overview";
import type { AdminBank, AdminOverview, CaseSummary, Freeze } from "@/lib/types";
import { AttentionList } from "./AttentionList";
import { MoneySaved } from "./MoneySaved";
import { PageTitle } from "./PageTitle";
import { RunMenu } from "./RunMenu";
import { Badge } from "./ui/Badge";
import { Loaded } from "./ui/Loaded";
import { Panel } from "./ui/Panel";

interface Data { overview: AdminOverview; cases: CaseSummary[]; freezes: Freeze[]; banks: AdminBank[] }

/** Waits for all four answers, because a part of them would show wrong totals. */
function useOverview(run: string): { data?: Data; error?: Error } {
  const overview = useApi<AdminOverview>(`/admin/overview${run}`);
  const cases = useList<CaseSummary>(`/cases${run}`);
  const freezes = useList<Freeze>(`/freezes${run}`);
  const banks = useList<AdminBank>("/admin/banks");
  const error = overview.error ?? cases.error ?? freezes.error ?? banks.error;
  if (!overview.data || !cases.data || !freezes.data || !banks.data) return { error };
  return {
    error,
    data: { overview: overview.data, cases: cases.data.items, freezes: freezes.data.items, banks: banks.data.items },
  };
}

export function Overview() {
  const run = useRunQuery();
  const query = useOverview(run);
  const caseHref = (id: number) => `/admin/cases/${id}${run}`;

  return (
    <>
      <PageTitle title="Overview"><RunMenu /></PageTitle>
      <Loaded query={query} shape="overview">
        {({ overview, cases, freezes, banks }) => {
          const labels = new Map(cases.map((c) => [c.id, c.label]));
          const caseName = (id: number | null) => (id === null ? "no case" : `case ${labels.get(id) ?? id}`);
          return (
            <>
              <MoneySaved totals={addUpMoney(cases)} />
              <AttentionList freezes={freezes} failures={overview.failures} banks={banks} caseName={caseName} caseHref={caseHref} />
              <div className="grid items-start gap-6 lg:grid-cols-2">
                <FrozenAtBanks freezes={freezes} banks={banks} />
                <Activity items={overview.activity} caseName={caseName} caseHref={caseHref} />
              </div>
              <Numbers overview={overview} />
            </>
          );
        }}
      </Loaded>
    </>
  );
}

function FrozenAtBanks({ freezes, banks }: { freezes: Freeze[]; banks: AdminBank[] }) {
  const rows = frozenByBank(freezes);
  const most = Math.max(1, ...rows.map((row) => row.amount));
  const paused = new Set(banks.filter((b) => b.suspended).map((b) => b.id));
  return (
    <Panel title="Frozen at each bank">
      <ul className="flex flex-col gap-4">
        {rows.map(({ bank, amount }) => (
          <li key={bank} className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <span className="font-semibold">{bank}</span>
              {paused.has(bank) && <Badge tone="lost">Access paused</Badge>}
              <span className="ml-auto font-medium text-frozen">{formatTaka(amount)}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-page" aria-hidden>
              <div
                className="h-full rounded-full bg-frozen-line transition-[width] duration-700"
                style={{ width: `${(amount / most) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

type ActivityProps = {
  items: AdminOverview["activity"];
  caseName: (id: number | null) => string;
  caseHref: (id: number) => string;
};

function Activity({ items, caseName, caseHref }: ActivityProps) {
  return (
    <Panel title="Latest activity">
      {items.length === 0 && <p className="text-muted">No activity yet. Steps from all banks appear here.</p>}
      <ul>
        {items.map((item) => (
          <li key={item.id} className="genie group flex gap-4">
            <span className="flex flex-col items-center" aria-hidden>
              <span className="mt-2 size-2.5 shrink-0 rounded-full bg-primary" />
              <span className="mt-1 w-px flex-1 bg-line group-last:hidden" />
            </span>
            <div className="min-w-0 pb-4 group-last:pb-0">
              <p className="font-medium wrap-break-word">{item.title}</p>
              <p className="flex flex-wrap gap-x-3 text-sm text-muted">
                {item.at && <span>{formatTime(item.at)}</span>}
                {item.banks.length > 0 && <span>{item.banks.join(", ")}</span>}
                {item.caseId !== null && (
                  <Link href={caseHref(item.caseId)} className="font-medium text-primary underline">
                    Open {caseName(item.caseId)}
                  </Link>
                )}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Numbers({ overview: { openCases, closedCases, llmCostUsd } }: { overview: AdminOverview }) {
  const count = openCases + closedCases;
  const numbers = [
    { text: "Open cases", value: openCases },
    { text: "Closed cases", value: closedCases },
    { text: "LLM cost", value: formatUsd(llmCostUsd) },
    { text: "Average per case", value: count ? formatUsd(llmCostUsd / count) : "No cases yet" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-4 rounded-panel border border-line bg-surface p-4 sm:p-6 md:grid-cols-4">
      {numbers.map(({ text, value }) => (
        <div key={text}>
          <dt className="text-sm text-muted">{text}</dt>
          <dd className="text-xl font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
