import { formatTaka } from "@/lib/format";
import type { CaseSummary } from "@/lib/types";

const parts = [
  { text: "Frozen", colour: "bg-frozen-line" },
  { text: "Taken as cash", colour: "bg-lost-line" },
  { text: "Not frozen", colour: "bg-line" },
];

/** Explains the colours once, above the table. */
export function MoneyKey() {
  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
      {parts.map(({ text, colour }) => (
        <li key={text} className="flex items-center gap-2"><span className={`size-3 rounded-sm ${colour}`} aria-hidden />{text}</li>
      ))}
    </ul>
  );
}

/** What happened to the money of one case. The amounts stand below, so the bar is only for the eye. */
export function MoneyBar({ item: { kind, state, stolen, frozen, takenAsCash } }: { item: CaseSummary }) {
  if (stolen === 0) {
    return <span className="text-muted">{kind === "THEFT" && state !== "CLOSED" ? "Amount not known yet" : "No stolen money"}</span>;
  }
  const amounts = [frozen, takenAsCash, Math.max(0, stolen - frozen - takenAsCash)];
  return (
    <div className="flex w-full flex-col gap-1 md:min-w-40 xl:whitespace-nowrap">
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {parts.map(({ text, colour }, i) => amounts[i] > 0 && (
          <span key={text} className={`min-w-1 transition-[flex-grow] duration-700 ${colour}`} style={{ flex: `${amounts[i]} 1 0%` }} />
        ))}
      </div>
      <p><span className="font-medium text-frozen">{formatTaka(frozen)}</span> of {formatTaka(stolen)} frozen</p>
      {takenAsCash > 0 && <p className="text-sm font-medium text-lost">{formatTaka(takenAsCash)} taken as cash</p>}
    </div>
  );
}
