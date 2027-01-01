"use client";

import Link from "next/link";
import { formatTime, formatUsd } from "@/lib/format";
import { useApi, useRunQuery } from "@/lib/hooks";
import type { AdminOverview } from "@/lib/types";
import { PageTitle } from "./PageTitle";
import { RunMenu } from "./RunMenu";
import { Loaded } from "./ui/Loaded";
import { Panel } from "./ui/Panel";

export function Overview() {
  const run = useRunQuery();
  const query = useApi<AdminOverview>(`/admin/overview${run}`);
  return (
    <>
      <PageTitle title="Overview"><RunMenu /></PageTitle>
      <Loaded query={query} shape="overview">
        {(data) => (
          <>
            <dl className="grid gap-4 rounded-panel border border-line bg-surface p-4 sm:grid-cols-3 sm:p-6">
              <Total text="Open cases" value={data.openCases} />
              <Total text="Closed cases" value={data.closedCases} />
              <Total text="LLM cost" value={formatUsd(data.llmCostUsd)} />
            </dl>
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <Panel title="What failed">
                {data.failures.length === 0 && <p className="text-muted">Nothing failed. Problems appear here with their reason.</p>}
                <ul className="divide-y divide-line">
                  {data.failures.map((failure) => (
                    <li key={failure.id} className="genie flex flex-col gap-1 py-3">
                      <p className="font-semibold text-lost">Failed: {failure.what}</p>
                      <p className="wrap-break-word">{failure.error}</p>
                      <Meta at={failure.at} caseId={failure.caseId} run={run} />
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title="Latest activity">
                {data.activity.length === 0 && <p className="text-muted">No activity yet. Steps from all banks appear here.</p>}
                <ul className="divide-y divide-line">
                  {data.activity.map((item) => (
                    <li key={item.id} className="genie flex flex-col gap-1 py-3">
                      <p className="font-medium wrap-break-word">{item.title}</p>
                      <Meta at={item.at} caseId={item.caseId} run={run} banks={item.banks} />
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}

function Total({ text, value }: { text: string; value: string | number }) {
  return <div><dt className="text-muted">{text}</dt><dd className="text-[28px] font-bold">{value}</dd></div>;
}

function Meta({ at, caseId, run, banks = [] }: { at: string; caseId: number | null; run: string; banks?: string[] }) {
  return (
    <p className="flex flex-wrap gap-x-4 text-sm text-muted">
      <span>{formatTime(at)}</span>
      {banks.length > 0 && <span>{banks.join(", ")}</span>}
      {caseId !== null && <Link href={`/admin/cases/${caseId}${run}`} className="font-medium text-primary underline">Open case</Link>}
    </p>
  );
}
