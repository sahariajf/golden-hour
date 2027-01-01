"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { formatTaka, formatTime, formatUsd } from "@/lib/format";
import { useApi, useRunQuery } from "@/lib/hooks";
import { HIDDEN } from "@/lib/labels";
import type { CallerMessage, CaseDetail } from "@/lib/types";
import { CaseBadges } from "./CaseBadges";
import { Corrections } from "./Corrections";
import { GoldenHour } from "./HourRing";
import { Letters } from "./Letters";
import { MoneyMap } from "./MoneyMap";
import { ReasonPanel } from "./ReasonPanel";
import { StepList } from "./StepList";
import { Loaded } from "./ui/Loaded";
import { Panel } from "./ui/Panel";

type Props = { id: string; base: "/admin/cases" | "/bank/cases" };

export function CaseView({ id, base }: Props) {
  const run = useRunQuery();
  const query = useApi<CaseDetail>(`/cases/${encodeURIComponent(id)}`);
  // Only the bank pages have the documents.
  const documentHref = base === "/bank/cases" ? (doc: string) => `/bank/documents?open=${encodeURIComponent(doc)}` : undefined;

  return (
    <>
      <Link href={`${base}${run}`} className="inline-flex items-center gap-2 self-start font-medium text-primary hover:underline">
        <ArrowLeft size={20} aria-hidden />All cases
      </Link>
      <Loaded query={query} shape="case">
        {(item) => (
          <>
            <Header item={item} />
            {item.kind === "THEFT" && (
              <Panel title="Where the money went">
                {item.accounts.length > 0
                  ? <MoneyMap accounts={item.accounts} transfers={item.transfers} />
                  : <p className="text-muted">No money followed yet. The map appears after the first look-up.</p>}
              </Panel>
            )}
            <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
              <div className="flex min-w-0 flex-col gap-6 lg:order-2">
                <ReasonPanel item={item} documentHref={documentHref} />
                <Corrections item={item} base={base} onSaved={(changed) => query.mutate(changed, { revalidate: false })} />
              </div>
              <Panel title="Steps"><StepList steps={item.steps} documentHref={documentHref} /></Panel>
            </div>
            <Letters item={item} />
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <Panel title="Messages from the caller">
                {item.messages.length === 0 && <p className="text-muted">No messages in this case.</p>}
                <ul className="flex flex-col gap-4">{item.messages.map((m) => <Message key={m.id} message={m} />)}</ul>
              </Panel>
              <Panel title="Linked cases">
                {item.linkedCases.length === 0 && <p className="text-muted">No linked cases. They appear here when two cases share an account.</p>}
                <ul className="flex flex-col gap-3">
                  {item.linkedCases.map((linked) => (
                    <li key={linked.id}>
                      <Link href={`${base}/${linked.id}${run}`} className="font-medium text-primary underline">{linked.label}</Link>: {linked.reason}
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

function Header({ item }: { item: CaseDetail }) {
  const stolenMoney = [
    { text: "Stolen", value: formatTaka(item.stolen), colour: "" },
    { text: "Frozen", value: formatTaka(item.frozen), colour: "text-frozen" },
    { text: "Taken as cash", value: formatTaka(item.takenAsCash), colour: item.takenAsCash ? "text-lost" : "" },
  ];
  const amounts = [
    ...(item.kind === "THEFT" ? stolenMoney : []),
    { text: "LLM cost", value: formatUsd(item.llmCostUsd), colour: "" },
  ];
  return (
    <header className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted">{item.label} in run {item.runLabel}, opened {formatTime(item.openedAt)}</p>
        <h1 className="text-[28px] font-bold wrap-break-word">{item.title}</h1>
      </div>
      <CaseBadges item={item} />
      <GoldenHour freezes={item.freezes} />
      <dl className="flex flex-wrap gap-x-12 gap-y-4">
        {amounts.map(({ text, value, colour }) => (
          <div key={text}>
            <dt className="text-sm text-muted">{text}</dt>
            <dd className={`text-xl font-semibold ${colour}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}

function Message({ message }: { message: CallerMessage }) {
  return (
    <li className="flex flex-col gap-2">
      <p className="text-sm text-muted">{message.bank}, {formatTime(message.at)}</p>
      <p className="font-medium">{message.customerName ?? `Name: ${HIDDEN}`}</p>
      <p>{message.summary}</p>
      <p className="rounded-control bg-page p-3 wrap-break-word whitespace-pre-wrap">{message.text ?? `Full message: ${HIDDEN}`}</p>
    </li>
  );
}
