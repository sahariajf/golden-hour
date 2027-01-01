import { CircleCheck } from "lucide-react";
import { useRef } from "react";
import type { AdminBank } from "@/lib/types";
import { Button } from "./ui/Button";

type Props = {
  banks: AdminBank[];
  isBusy: (officerId: number) => boolean;
  /** Answers true if the officer is approved now. */
  onApprove: (officerId: number) => Promise<boolean>;
};

/** The officers who can't work until the admin says yes. They come first on the page. */
export function ApprovalPanel({ banks, isBusy, onApprove }: Props) {
  const panel = useRef<HTMLElement>(null);
  const waiting = banks.flatMap((bank) =>
    bank.officers.filter((o) => o.access === "PENDING").map((officer) => ({ officer, bank })),
  );

  async function approve(id: number) {
    // The button goes away with its officer, so the keyboard focus needs a new place.
    if (await onApprove(id)) panel.current?.focus();
  }

  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-labelledby="waiting"
      className={`rounded-panel p-4 outline-none sm:px-6 ${waiting.length ? "bg-dusk text-white" : "border border-line bg-surface"}`}
    >
      <h2 id="waiting" aria-live="polite" className={waiting.length ? "pb-2 text-xl font-semibold" : "flex items-center gap-3"}>
        {waiting.length === 0 && <CircleCheck size={24} className="shrink-0 text-good" aria-hidden />}
        {waiting.length ? `Waiting for approval (${waiting.length})` : "No one waits for approval. New requests appear here."}
      </h2>
      <ul className="divide-y divide-white/20">
        {waiting.map(({ officer, bank }) => (
          <li key={officer.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-dusk-raised font-semibold" aria-hidden>
              {firstLetter(officer.name)}
            </span>
            <div className="min-w-0 flex-1 basis-40">
              <p className="font-medium wrap-break-word">{officer.name}</p>
              <p className="text-sm wrap-break-word text-white/80">{officer.email}</p>
            </div>
            <span className="rounded-full border border-white/50 px-3 py-1 text-sm font-medium">{bank.name}</span>
            <Button
              variant="gold"
              className="w-full sm:w-auto"
              progress={isBusy(officer.id) ? "busy" : null}
              aria-label={`Approve ${officer.name} for ${bank.name}`}
              onClick={() => approve(officer.id)}
            >
              Approve
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A Bangla letter can be made of more than one character. */
function firstLetter(name: string): string {
  const [first] = new Intl.Segmenter("bn", { granularity: "grapheme" }).segment(name.trim());
  return first?.segment.toUpperCase() ?? "?";
}
