"use client";

import { CircleAlert, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatTaka, formatTime } from "@/lib/format";
import { endingSoon } from "@/lib/overview";
import type { AdminBank, AdminOverview, Freeze } from "@/lib/types";
import { ENDS_SOON, HourRing } from "./HourRing";
import { Button } from "./ui/Button";
import { Panel } from "./ui/Panel";

const FIRST = 5;

interface Item { key: string; icon: React.ReactNode; title: string; text: string; href: string | null; action: string }

type Props = {
  freezes: Freeze[];
  failures: AdminOverview["failures"];
  banks: AdminBank[];
  /** "case K-1", or "no case". */
  caseName: (id: number | null) => string;
  caseHref: (id: number) => string;
};

/** What a person should look at now: freezes that end, what failed, and officers who wait. */
export function AttentionList({ freezes, failures, banks, caseName, caseHref }: Props) {
  const [all, setAll] = useState(false);
  const hrefOf = (id: number | null) => (id === null ? null : caseHref(id));

  const items: Item[] = [
    ...endingSoon(freezes, ENDS_SOON).map(({ freeze, minutes }) => ({
      key: `freeze-${freeze.id}`,
      icon: <HourRing minutes={minutes} size={44} />,
      title: `A freeze ends in ${minutes} city ${minutes === 1 ? "minute" : "minutes"}`,
      text: `${formatTaka(freeze.amount)} at ${freeze.bank}, ${caseName(freeze.caseId)}`,
      href: hrefOf(freeze.caseId),
      action: "Open case",
    })),
    ...failures.map((failure) => ({
      key: `failure-${failure.id}`,
      icon: <CircleAlert size={28} className="text-lost" aria-hidden />,
      title: `Failed: ${failure.what}`,
      text: [failure.error, formatTime(failure.at), caseName(failure.caseId)].filter(Boolean).join(", "),
      href: hrefOf(failure.caseId),
      action: "Open case",
    })),
    ...banks.flatMap((bank) => {
      const waiting = bank.officers.filter((o) => o.access === "PENDING").length;
      if (waiting === 0) return [];
      return [{
        key: `bank-${bank.id}`,
        icon: <UserPlus size={28} className="text-urgent" aria-hidden />,
        title: waiting === 1 ? "1 officer waits for approval" : `${waiting} officers wait for approval`,
        text: bank.name,
        href: "/admin/banks",
        action: "Review",
      }];
    }),
  ];

  return (
    <Panel title="Needs attention">
      {items.length === 0 && (
        <p className="text-muted">Nothing needs you now. Freezes that end soon, failures and waiting officers appear here.</p>
      )}
      <ul className="divide-y divide-line">
        {(all ? items : items.slice(0, FIRST)).map((item) => (
          <li key={item.key} className="genie flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
            <span className="flex w-11 shrink-0 justify-center">{item.icon}</span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold wrap-break-word">{item.title}</p>
              <p className="text-sm wrap-break-word text-muted">{item.text}</p>
            </div>
            {item.href && (
              <Link
                href={item.href}
                aria-label={`${item.action}: ${item.title}`}
                className="inline-flex h-12 items-center rounded-control border border-field px-4 font-medium hover:bg-page"
              >
                {item.action}
              </Link>
            )}
          </li>
        ))}
      </ul>
      {items.length > FIRST && (
        <Button variant="secondary" className="mt-3" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </Button>
      )}
    </Panel>
  );
}
