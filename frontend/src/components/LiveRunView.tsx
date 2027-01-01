"use client";

import { useState } from "react";
import { useApi, useRunQuery } from "@/lib/hooks";
import { RUN_STATUS } from "@/lib/labels";
import type { LiveRun, Story } from "@/lib/types";
import { PageTitle } from "./PageTitle";
import { RunMenu } from "./RunMenu";
import { StartRun } from "./StartRun";
import { StoryPlayer } from "./StoryPlayer";
import { Badge } from "./ui/Badge";
import { EmptyState } from "./ui/EmptyState";
import { Loaded } from "./ui/Loaded";

/** Shows how we work, message by message: live, or played again with the real times. */
export function LiveRunView() {
  const query = useApi<LiveRun>(`/admin/live${useRunQuery()}`, 1500);
  return (
    <>
      <PageTitle title="Live run"><RunMenu /></PageTitle>
      <p className="max-w-prose text-muted">Choose a message. The clock starts when it arrived, and each step appears at the second it really happened. Everything runs by itself: nobody clicks or approves anything.</p>
      <Loaded query={query} shape="cards">
        {(data) => (
          <>
            {data.canStart && data.run?.status !== "RUNNING" && <StartRun />}
            {data.run ? <Stories key={data.run.id} data={data} /> : <EmptyState>No run yet. Its messages appear here one by one.</EmptyState>}
          </>
        )}
      </Loaded>
    </>
  );
}

function Stories({ data }: { data: LiveRun }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const { run, stories } = data;
  const isRunning = run?.status === "RUNNING";
  // A live run starts with its first message and stays there, so that a new one doesn't interrupt anybody who explains.
  const story = stories.find(({ id }) => id === chosen) ?? (isRunning ? stories[0] : undefined);
  if (stories.length === 0) {
    return <EmptyState>{run?.status === "ENDED" ? "This run has no messages." : "The run is starting. The first message comes in about a minute."}</EmptyState>;
  }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_2fr]">
      <section aria-labelledby="messages" className="flex min-w-0 flex-col gap-3">
        <h2 id="messages" className="text-xl font-semibold">Messages ({stories.length})</h2>
        <p className="text-sm text-muted">Run {run?.label}, {run && RUN_STATUS[run.status].toLowerCase()}</p>
        <ol className="flex flex-col gap-2">
          {stories.map((item) => <li key={item.id}><MessageButton story={item} isChosen={item.id === story?.id} onChoose={() => setChosen(item.id)} /></li>)}
        </ol>
      </section>
      {story ? <StoryPlayer key={story.id} data={data} story={story} /> : <EmptyState>Choose a message on this page to start the clock.</EmptyState>}
    </div>
  );
}

function MessageButton({ story, isChosen, onChoose }: { story: Story; isChosen: boolean; onChoose: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={isChosen}
      onClick={onChoose}
      className="flex w-full cursor-pointer flex-col gap-1 rounded-control border border-line bg-surface p-3 text-left hover:border-field aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary"
    >
      <span className="text-sm text-muted">{story.customerName}, {story.bank}</span>
      <span className="line-clamp-2 font-medium wrap-break-word">{story.text}</span>
      {story.doneAt === null && <span><Badge tone="urgent">Working on it</Badge></span>}
    </button>
  );
}
