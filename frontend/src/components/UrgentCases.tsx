"use client";

import { Siren } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatTaka } from "@/lib/format";
import { endingSoon } from "@/lib/overview";
import type { CaseSummary, Freeze } from "@/lib/types";
import { ENDS_SOON, HourRing } from "./HourRing";
import { Button } from "./ui/Button";

const FIRST = 3;

type Props = { cases: CaseSummary[]; freezes: Freeze[]; hrefOf: (id: number) => string };

/** The cases that can lose money in the next minutes. They stay in the table too, so that it is complete. */
export function UrgentCases({ cases, freezes, hrefOf }: Props) {
  const [all, setAll] = useState(false);
  const ending = endingSoon(freezes, ENDS_SOON);
  const urgent = cases
    .filter((c) => c.urgent)
    .map((item) => ({ item, ends: ending.find(({ freeze }) => freeze.caseId === item.id) }))
    .sort((a, b) => (a.ends?.minutes ?? Infinity) - (b.ends?.minutes ?? Infinity) || b.item.id - a.item.id);
  if (urgent.length === 0) return null;

  return (
    <section aria-labelledby="urgent" className="rounded-panel bg-dusk p-4 text-white sm:px-6">
      <h2 id="urgent" className="pb-2 text-xl font-semibold">Urgent ({urgent.length})</h2>
      <ul className="divide-y divide-white/20">
        {(all ? urgent : urgent.slice(0, FIRST)).map(({ item, ends }) => (
          <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
            <span className="flex w-11 shrink-0 justify-center">
              {ends ? <HourRing minutes={ends.minutes} size={44} /> : <Siren size={28} className="text-gold" aria-hidden />}
            </span>
            <div className="min-w-0 flex-1 basis-48">
              <p className="font-semibold wrap-break-word">{item.label}: {item.title}</p>
              <p className="text-sm text-white/80">
                {item.urgent}.
                {ends && ` ${formatTaka(ends.freeze.amount)} at ${ends.freeze.bank} is held for ${ends.minutes} more city ${ends.minutes === 1 ? "minute" : "minutes"}.`}
              </p>
            </div>
            <Link
              href={hrefOf(item.id)}
              aria-label={`Open case ${item.label}`}
              className="inline-flex h-12 w-full items-center justify-center rounded-control bg-gold px-4 font-medium text-dusk hover:opacity-90 focus-visible:outline-white sm:w-auto"
            >
              Open case
            </Link>
          </li>
        ))}
      </ul>
      {urgent.length > FIRST && (
        <Button variant="onDark" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${urgent.length}`}
        </Button>
      )}
    </section>
  );
}
