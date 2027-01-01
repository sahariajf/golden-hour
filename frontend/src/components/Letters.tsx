import { HIDDEN } from "@/lib/labels";
import type { CaseDetail } from "@/lib/types";
import { Panel } from "./ui/Panel";

/** What we told the caller and the bank in the end. */
export function Letters({ item }: { item: CaseDetail }) {
  const letters = [
    { title: "Our letter to the caller", text: item.messageToCaller },
    { title: "Our report to the bank", text: item.reportToBank },
  ];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      {letters.map(({ title, text }) => (
        <Panel key={title} title={title}>
          {text
            ? <p className="max-w-prose wrap-break-word whitespace-pre-wrap">{text}</p>
            : <p className="text-muted">{item.state === "CLOSED" ? HIDDEN : "We write this when the case closes."}</p>}
        </Panel>
      ))}
    </div>
  );
}
