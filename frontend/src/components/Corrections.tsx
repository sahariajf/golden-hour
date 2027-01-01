"use client";

import { Lightbulb } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatClock } from "@/lib/format";
import type { CaseDetail } from "@/lib/types";
import { CorrectionForm } from "./CorrectionForm";
import { Button } from "./ui/Button";
import { Panel } from "./ui/Panel";

type Props = { item: CaseDetail; base: string; onSaved: (item: CaseDetail) => unknown };

/** Officers know things that no record shows. Here they teach the AI, and see where it learned from them. */
export function Corrections({ item, base, onSaved }: Props) {
  const [open, setOpen] = useState(false);
  const { corrections, usedCorrections, decisions } = item;
  if (corrections.length + usedCorrections.length + decisions.length === 0) return null;

  return (
    <>
      {usedCorrections.length > 0 && (
        <section className="rounded-panel bg-good-soft p-4 text-good sm:p-6">
          <h2 className="mb-4 flex items-center gap-2 text-xl font-semibold"><Lightbulb size={20} aria-hidden />An officer&apos;s correction helped here</h2>
          <ul className="flex flex-col gap-4">
            {usedCorrections.map((used) => (
              <li key={used.id} className="flex flex-col gap-2 wrap-break-word">
                <p className="font-medium">{used.how}</p>
                <p>The officer of {used.bank} wrote: &ldquo;{used.reason}&rdquo;</p>
                <p>
                  Learned from <Link href={`${base}/${used.fromCaseId}`} className="font-medium underline">case {used.fromCaseLabel} in run {used.fromRunLabel}</Link>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(corrections.length > 0 || decisions.length > 0) && (
        <Panel title="Officer corrections">
          <div className="flex flex-col gap-4">
            {corrections.length === 0 && <p className="text-muted">Do you know something that we couldn&apos;t see? Tell us, and the AI uses it in similar cases.</p>}
            <ul className="flex flex-col gap-4 empty:hidden">
              {corrections.map((correction) => (
                <li key={correction.id} className="flex flex-col gap-1 wrap-break-word">
                  <p className="text-sm text-muted">{correction.by}, {correction.bank}, {formatClock(correction.at)}</p>
                  <p className="font-medium">{correction.reason}</p>
                  <p className="text-sm text-muted">We had decided: {correction.weDecided}</p>
                </li>
              ))}
            </ul>
            {decisions.length > 0 && <Button variant="secondary" className="self-start" onClick={() => setOpen(true)}>This decision is wrong</Button>}
          </div>
        </Panel>
      )}
      {open && <CorrectionForm item={item} onSaved={onSaved} onClose={() => setOpen(false)} />}
    </>
  );
}
