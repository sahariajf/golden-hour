"use client";

import { formatTime, formatUsd } from "@/lib/format";
import { useList, useRunQuery } from "@/lib/hooks";
import type { Answer } from "@/lib/types";
import { Codes } from "./Codes";
import { PageTitle } from "./PageTitle";
import { RunMenu } from "./RunMenu";
import { Loaded } from "./ui/Loaded";

type Props = { documentHref?: (id: string) => string };

/** Questions and thanks need no case, so they have their own list. */
export function AnswerList({ documentHref }: Props) {
  const run = useRunQuery();
  const query = useList<Answer>(`/answers${run}`);
  return (
    <>
      <PageTitle title="Questions"><RunMenu /></PageTitle>
      <p className="text-muted">Messages that the AI answered without opening a case.</p>
      <Loaded
        query={query}
        shape="cards"
        isEmpty={({ items }) => items.length === 0}
        empty="No questions yet. They appear here when a customer asks about opening hours, charges or their own account."
      >
        {({ items }) => (
          <ul className="flex flex-col gap-4">
            {items.map((answer) => (
              <li key={answer.id} className="genie flex flex-col gap-3 rounded-panel border border-line bg-surface p-4 sm:p-6">
                <p className="text-sm text-muted">{answer.customerName}, {answer.bank}, {formatTime(answer.at)}</p>
                <p className="font-medium wrap-break-word whitespace-pre-wrap">{answer.text}</p>
                <p className="max-w-prose rounded-control bg-page p-3 wrap-break-word whitespace-pre-wrap">{answer.reply}</p>
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                  <Codes label="Answer from" ids={answer.documents} hrefOf={documentHref} />
                  <p className="text-sm text-muted">LLM cost {formatUsd(answer.llmCostUsd)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
    </>
  );
}
