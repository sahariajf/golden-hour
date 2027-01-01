"use client";

import Link from "next/link";
import { formatTaka } from "@/lib/format";
import { useList, useRunQuery } from "@/lib/hooks";
import { FREEZE_KIND, FREEZE_STATUS } from "@/lib/labels";
import type { Freeze } from "@/lib/types";
import { ENDS_SOON, HourRing } from "./HourRing";
import { PageTitle } from "./PageTitle";
import { RunMenu } from "./RunMenu";
import { Badge } from "./ui/Badge";
import { Loaded } from "./ui/Loaded";
import { Cell, rowClass, Table } from "./ui/Table";

export function FreezeList() {
  const run = useRunQuery();
  const query = useList<Freeze>(`/freezes${run}`);
  return (
    <>
      <PageTitle title="Freezes"><RunMenu /></PageTitle>
      <Loaded
        query={query}
        isEmpty={({ items }) => items.length === 0}
        empty="No freezes yet. They appear here when the AI freezes money at your bank."
      >
        {({ items }) => (
          <Table caption="Freezes" head={["Account", "Amount", "Kind", "State", "Time left", "Case"]}>
            {items.map((freeze) => (
              <tr key={freeze.id} className={rowClass}>
                <Cell label="Account"><span className="font-medium">{freeze.accountId}</span></Cell>
                <Cell label="Amount"><span className="font-medium text-frozen">{formatTaka(freeze.amount)}</span></Cell>
                <Cell label="Kind">{FREEZE_KIND[freeze.kind]}</Cell>
                <Cell label="State"><Badge tone={FREEZE_STATUS[freeze.status].tone}>{FREEZE_STATUS[freeze.status].text}</Badge></Cell>
                <Cell label="Time left"><TimeLeft minutes={freeze.minutesLeft} /></Cell>
                <Cell label="Case">
                  {freeze.caseId === null
                    ? <span className="text-muted">No case</span>
                    : <Link href={`/bank/cases/${freeze.caseId}${run}`} className="font-medium text-primary underline">Open case</Link>}
                </Cell>
              </tr>
            ))}
          </Table>
        )}
      </Loaded>
    </>
  );
}

function TimeLeft({ minutes }: { minutes: number | null }) {
  if (minutes === null) return <span className="text-muted">No end time</span>;
  const text = `${minutes} city ${minutes === 1 ? "minute" : "minutes"}`;
  return (
    <span className="inline-flex items-center gap-3">
      <HourRing minutes={minutes} />
      {minutes <= ENDS_SOON ? <Badge tone="urgent">Ends soon: {text}</Badge> : text}
    </span>
  );
}
