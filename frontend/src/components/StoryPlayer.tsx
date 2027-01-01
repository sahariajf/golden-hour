"use client";

import { Brain, CircleCheck, CircleX, Mail, MessageSquareText, Pause, Play, RotateCcw, Scale, Search, Send, SkipForward, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { formatStopwatch, formatTime, formatUsd } from "@/lib/format";
import { OUTCOME, STEP_KIND } from "@/lib/labels";
import type { LiveRun, Moment, Story } from "@/lib/types";
import { useStoryClock } from "@/lib/use-story-clock";
import { Codes } from "./Codes";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";

/** Who acts. This is the idea of the product: the AI reads and judges, and our code looks up, checks and acts. */
const WHO: Record<Moment["kind"], { text: string; icon: LucideIcon; colour: string }> = {
  MESSAGE: { text: "Customer", icon: MessageSquareText, colour: "bg-dusk text-gold" },
  AI: { text: "AI", icon: Brain, colour: "bg-unsure-soft text-unsure" },
  EVENT: { text: STEP_KIND.EVENT, icon: Mail, colour: "bg-page text-muted" },
  LOOK_UP: { text: "Our code looks up", icon: Search, colour: "bg-frozen-soft text-frozen" },
  DECISION: { text: STEP_KIND.DECISION, icon: Scale, colour: "bg-unsure-soft text-unsure" },
  ACTION: { text: "Our code acts", icon: Send, colour: "bg-frozen-soft text-frozen" },
  RESULT: { text: "Answer", icon: CircleCheck, colour: "bg-good-soft text-good" },
  ERROR: { text: STEP_KIND.ERROR, icon: CircleX, colour: "bg-lost-soft text-lost" },
};

const SPEEDS = [1, 5, 20];

export function StoryPlayer({ data, story }: { data: LiveRun; story: Story }) {
  const clock = useStoryClock(data, story);
  // The newest step stands right below the clock, so nobody has to scroll while it plays.
  const shown = story.moments.filter((moment) => moment.at <= clock.at).reverse();
  const outcome = clock.isOver && story.outcome ? OUTCOME[story.outcome] : null;

  return (
    <article aria-label={story.title} className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-panel bg-dusk p-4 text-white sm:p-6 lg:sticky lg:top-[calc(var(--navbar,0px)+16px)] lg:z-10">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div>
            <p className="text-white/80">{clock.isLive ? "Live, since the message" : "Since the message"}</p>
            <p className="text-5xl font-bold text-gold tabular-nums" role="timer">{formatStopwatch(clock.at - clock.first)}</p>
            <p className="text-sm text-white/80">{cityTime(data, clock.at)}</p>
          </div>
          <Milestones story={story} at={clock.at} first={clock.first} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {clock.isLive
            ? <Button variant="gold" onClick={clock.restart}><RotateCcw size={20} aria-hidden />Play from the start</Button>
            : (
              <>
                <Button variant="gold" onClick={clock.toggle}>
                  {clock.isPlaying ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}{clock.isPlaying ? "Pause" : clock.isOver ? "Play again" : "Play"}
                </Button>
                <Button variant="onDark" disabled={!clock.next} onClick={clock.toNext}><SkipForward size={20} aria-hidden />Next step</Button>
                <div role="group" aria-label="Speed" className="flex gap-1">
                  {SPEEDS.map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      aria-pressed={clock.speed === speed}
                      onClick={() => clock.setSpeed(speed)}
                      className="h-12 cursor-pointer rounded-control px-3 font-medium hover:bg-dusk-raised focus-visible:outline-gold aria-pressed:bg-dusk-raised aria-pressed:text-gold"
                    >
                      {speed === 1 ? "Real speed" : `${speed} times`}
                    </button>
                  ))}
                </div>
              </>
            )}
        </div>
      </div>

      {clock.isOver && (
        <div className="flex flex-wrap items-center gap-4 rounded-panel border border-line bg-surface p-4">
          {outcome && <Badge tone={outcome.tone}>{outcome.text}</Badge>}
          <p>Finished after {formatStopwatch(story.doneAt! - clock.first)}. The AI cost {formatUsd(costOf(story))}.</p>
          {story.caseId !== null && data.run && <Link href={`/admin/cases/${story.caseId}?run=${data.run.id}`} className="font-medium text-primary underline">Open case {story.label} with its money map</Link>}
        </div>
      )}
      {!clock.isOver && <p className="text-muted">{clock.next || story.doneAt === null ? "Waiting for the next step" : "Nothing more happened in this run."}</p>}
      <ol className="flex flex-col gap-2" aria-live="polite">
        {shown.map((moment) => <MomentRow key={moment.id} moment={moment} seconds={moment.at - clock.first} />)}
      </ol>
    </article>
  );
}

const costOf = (story: Story) => story.moments.reduce((sum, { ai }) => sum + (ai?.costUsd ?? 0), 0);

function cityTime({ run }: LiveRun, at: number): string {
  if (!run?.cityStart || !run.secondsPerMinute) return "";
  const time = new Date(Date.parse(run.cityStart) + (at / run.secondsPerMinute) * 60_000).toISOString();
  return `City time ${formatTime(time)}. One city minute takes ${run.secondsPerMinute} seconds.`;
}

function Milestones({ story, at, first }: { story: Story; at: number; first: number }) {
  const times = [
    { text: "Bank asked", at: story.moments.find((moment) => moment.milestone === "ASKED_BANK")?.at },
    { text: "Money frozen", at: story.moments.find((moment) => moment.milestone === "FROZEN")?.at },
  ];
  return (
    <dl className="flex gap-6">
      {times.map((time) => time.at !== undefined && time.at <= at && (
        <div key={time.text} className="appear">
          <dt className="text-sm text-white/80">{time.text}</dt>
          <dd className="text-2xl font-semibold tabular-nums">{formatStopwatch(time.at - first)}</dd>
        </div>
      ))}
    </dl>
  );
}

function MomentRow({ moment, seconds }: { moment: Moment; seconds: number }) {
  const who = WHO[moment.kind];
  const Icon = who.icon;
  return (
    <li className="appear flex gap-3 rounded-panel border border-line bg-surface p-4">
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${who.colour}`}><Icon size={20} aria-hidden /></span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex justify-between gap-4 text-sm text-muted"><span>{who.text}</span><span className="tabular-nums">{formatStopwatch(seconds)}</span></p>
        <h3 className="font-semibold wrap-break-word">{moment.ai ? sentence(moment.title) : moment.title}</h3>
        {moment.ai && <p className="text-sm text-muted">{moment.ai.model}, {moment.ai.seconds.toFixed(1)} seconds, {formatUsd(moment.ai.costUsd)}</p>}
        {moment.reason && <p className="wrap-break-word">{moment.reason}</p>}
        {moment.result && <p className="wrap-break-word whitespace-pre-wrap">{moment.result}</p>}
        <Codes label="Rule" ids={moment.documents} />
        <Codes label="Evidence" ids={moment.evidence} />
        {moment.unsure.length > 0 && <p className="rounded-control bg-unsure-soft px-3 py-2 text-sm text-unsure">Not sure: {moment.unsure.join("; ")}</p>}
      </div>
    </li>
  );
}

const sentence = (text: string) => text[0]?.toUpperCase() + text.slice(1);
