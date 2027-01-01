import { CONFIDENCE, OUTCOME, STATE } from "@/lib/labels";
import type { CaseSummary } from "@/lib/types";
import { Badge } from "./ui/Badge";

/** The outcome says more than "Closed", so it takes its place. */
export function CaseBadges({ item }: { item: CaseSummary }) {
  const status = item.outcome ? OUTCOME[item.outcome] : STATE[item.state];
  const confidence = item.confidence && CONFIDENCE[item.confidence];
  return (
    <span className="flex flex-wrap gap-2">
      {item.urgent && <Badge tone="urgent">Urgent: {item.urgent}</Badge>}
      <Badge tone={status.tone}>{status.text}</Badge>
      {confidence && <Badge tone={confidence.tone}>{confidence.text}</Badge>}
    </span>
  );
}
