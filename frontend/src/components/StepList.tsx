"use client";

import { CircleCheck, CircleX, Mail, Scale, Search, Send, type LucideIcon } from "lucide-react";
import { formatClock, formatTime } from "@/lib/format";
import { useArrivals } from "@/lib/hooks";
import { STEP_KIND } from "@/lib/labels";
import type { Step } from "@/lib/types";
import { Codes } from "./Codes";

const icons: Record<Step["kind"], LucideIcon> = {
  EVENT: Mail, LOOK_UP: Search, DECISION: Scale, ACTION: Send, RESULT: CircleCheck, ERROR: CircleX,
};

type Props = { steps: Step[]; documentHref?: (id: string) => string };

/** Newest first. Only a step that comes while you watch slides in. */
export function StepList({ steps, documentHref }: Props) {
  const arrivals = useArrivals(steps.map((s) => s.id));
  if (steps.length === 0) return <p className="text-muted">No steps yet. Each look-up, decision and action appears here.</p>;

  return (
    <ol className="flex flex-col divide-y divide-line">
      {[...steps].sort((a, b) => b.id - a.id).map((step) => {
        const Icon = icons[step.kind];
        const failed = step.kind === "ERROR";
        return (
          <li
            key={step.id}
            className={`genie flex gap-3 py-4 ${arrivals.isNew(step.id) ? "arrive" : ""}`}
            onAnimationEnd={({ animationName }) => animationName === "arrive" && arrivals.markSeen(step.id)}
          >
            <Icon size={20} aria-hidden className={`mt-0.5 shrink-0 ${failed ? "text-lost" : "text-muted"}`} />
            <div className="flex min-w-0 flex-col gap-1">
              <p className={`text-sm ${failed ? "font-semibold text-lost" : "text-muted"}`}>{STEP_KIND[step.kind]}</p>
              <h3 className="font-semibold wrap-break-word">{step.title}</h3>
              {step.reason && <p className="wrap-break-word">{step.reason}</p>}
              {step.result && <p className="wrap-break-word whitespace-pre-wrap"><span className="text-muted">Result: </span>{step.result}</p>}
              <Codes label="Rule" ids={step.documents} hrefOf={documentHref} />
              <Codes label="Evidence" ids={step.evidence} />
              {step.unsure.length > 0 && (
                <p className="rounded-control bg-unsure-soft px-3 py-2 text-sm text-unsure">Not sure: {step.unsure.join("; ")}</p>
              )}
              <p className="text-sm text-muted">
                {step.cityTime && <>City time {formatTime(step.cityTime)} · </>}Real time {formatClock(step.realTime)}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
