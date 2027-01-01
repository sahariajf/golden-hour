import { CONFIDENCE } from "@/lib/labels";
import type { CaseDetail } from "@/lib/types";
import { Codes } from "./Codes";
import { Badge } from "./ui/Badge";
import { Panel } from "./ui/Panel";

type Props = { item: CaseDetail; documentHref?: (id: string) => string };

/** Why the AI did this, from its newest decision, and what it doubts. */
export function ReasonPanel({ item, documentHref }: Props) {
  const decision = item.steps
    .filter((s) => s.kind === "DECISION")
    .reduce<CaseDetail["steps"][number] | null>((newest, s) => (newest && newest.id > s.id ? newest : s), null);
  const confidence = item.confidence && CONFIDENCE[item.confidence];

  return (
    <>
      <Panel title="Why">
        {decision ? (
          <div className="flex flex-col gap-3">
            <p className="font-semibold">{decision.title}</p>
            {decision.reason && <p>{decision.reason}</p>}
            <Codes label="Rule" ids={decision.documents} hrefOf={documentHref} />
            <Codes label="Evidence" ids={decision.evidence} />
            {confidence && <p className="flex items-center gap-2">How sure: <Badge tone={confidence.tone}>{confidence.text}</Badge></p>}
          </div>
        ) : (
          <p className="text-muted">No decision yet. The reason, the rule and the evidence appear here.</p>
        )}
      </Panel>
      <section className="rounded-panel bg-unsure-soft p-4 text-unsure sm:p-6">
        <h2 className="mb-4 text-xl font-semibold">Doubts</h2>
        {item.unsure.length > 0 ? (
          <ul className="flex list-disc flex-col gap-2 pl-5">{item.unsure.map((doubt) => <li key={doubt}>{doubt}</li>)}</ul>
        ) : (
          <p>The AI has no open doubts about this case.</p>
        )}
      </section>
    </>
  );
}
