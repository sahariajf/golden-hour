"use client";

import { Brain, CircleCheck, CircleX, Mail, MessageSquareText, Pause, Play, RotateCcw, Scale, Search, Send, SkipForward, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { formatStopwatch, formatTime, formatUsd } from "@/lib/format";
import { OUTCOME, STEP_KIND } from "@/lib/labels";
import type { LiveRun, Moment, Story } from "@/lib/types";
import { useStoryClock } from "@/lib/use-story-clock";
import { Codes } from "./Codes";
import { StoryStage } from "./StoryStage";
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
  const shown = story.moments.slice(0, clock.shown);
  const outcome = clock.isOver && story.outcome ? OUTCOME[story.outcome] : null;

  // The first step stands on top, so the list follows the newest one down.
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: calm ? "auto" : "smooth" });
  }, [clock.shown, clock.isOver]);

  return (
    <article aria-label={story.title} className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-panel bg-dusk p-4 text-white sm:p-6">
        <div className="grid items-center gap-x-6 gap-y-4 xl:min-h-64 xl:grid-cols-[13rem_1fr]">
          <div className="flex flex-wrap gap-x-10 gap-y-4 xl:flex-col">
            <div>
              <p className="text-white/80">{clock.isLive ? "Live, since the message" : "Since the message"}</p>
              <p className="text-5xl font-bold text-gold tabular-nums" role="timer">{formatStopwatch(clock.at - clock.first)}</p>
              <p className="text-sm text-white/80">{cityTime(data, clock.at)}</p>
            </div>
            <Times shown={shown} first={clock.first} />
          </div>
          <StoryStage story={story} shown={shown} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {clock.isLive
            ? <Button variant="gold" onClick={clock.restart}><RotateCcw size={20} aria-hidden />Play from the start</Button>
            : (
              <>
                <Button variant="gold" onClick={clock.toggle}>
                  {clock.isPlaying ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}{clock.isPlaying ? "Pause" : clock.isOver ? "Play again" : "Play"}
                </Button>
                <Button variant="onDark" disabled={!clock.hasNext} onClick={clock.toNext}><SkipForward size={20} aria-hidden />Next step</Button>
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

      <ol ref={list} tabIndex={0} aria-label="Steps" aria-live="polite" className="flex flex-col gap-2 overflow-y-auto p-1 lg:max-h-[max(20rem,calc(100vh-32rem))]">
        {shown.map((moment, index) => <MomentRow key={moment.id} moment={moment} seconds={moment.at - clock.first} isNewest={index === shown.length - 1 && !clock.isOver} />)}
        {!clock.isOver && <li className="p-2 text-muted">{clock.hasNext || story.doneAt === null ? "Waiting for the next step" : "Nothing more happened in this run."}</li>}
      </ol>
      {clock.isOver && (
        <div className="appear flex flex-col gap-2 rounded-panel border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {outcome && <Badge tone={outcome.tone}>{outcome.text}</Badge>}
            <p>Finished after {formatStopwatch(story.doneAt! - clock.first)}. The AI cost {formatUsd(costOf(story))}.</p>
          </div>
          <p className="text-muted">We keep every reason. It goes into the report to the bank, and an officer can read it and correct us.</p>
          {story.caseId !== null && data.run && <Link href={`/admin/cases/${story.caseId}?run=${data.run.id}`} className="self-start font-medium text-primary underline">Open case {story.label} with its money map</Link>}
        </div>
      )}
    </article>
  );
}

const costOf = (story: Story) => story.moments.reduce((sum, { ai }) => sum + (ai?.costUsd ?? 0), 0);

function cityTime({ run }: LiveRun, at: number): string {
  if (!run?.cityStart || !run.secondsPerMinute) return "";
  const time = new Date(Date.parse(run.cityStart) + (at / run.secondsPerMinute) * 60_000).toISOString();
  return `City time ${formatTime(time)}`;
}

/** Our own speed, and the time that the bank itself needs. Only the first is in our hands. */
function Times({ shown, first }: { shown: Moment[]; first: number }) {
  const asked = shown.find((moment) => moment.milestone === "ASKED_BANK");
  const frozen = shown.find((moment) => moment.milestone === "FROZEN");
  const request = frozen && shown.findLast((moment) => moment.action === "REQUEST_FREEZE" && moment.kind === "ACTION" && moment.at < frozen.at && moment.bank === frozen.bank);
  const times = [
    asked && { text: "We asked the bank after", value: asked.at - first },
    frozen && request && { text: "The bank answered after another", value: frozen.at - request.at },
  ].filter((time) => time !== undefined);
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-2 xl:flex-col">
      {times.map(({ text, value }) => (
        <div key={text} className="appear">
          <dt className="text-sm text-white/80">{text}</dt>
          <dd className="text-2xl font-semibold tabular-nums">{formatStopwatch(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function MomentRow({ moment, seconds, isNewest }: { moment: Moment; seconds: number; isNewest: boolean }) {
  const who = WHO[moment.kind];
  const Icon = who.icon;
  const text = moment.partner === "CUSTOMER" && moment.kind === "RESULT" ? "The customer answers" : moment.partner === "BANK" && moment.kind === "RESULT" ? "The bank answers" : who.text;
  return (
    <li className={`appear flex gap-3 rounded-panel border bg-surface p-4 ${isNewest ? "border-primary ring-1 ring-primary" : "border-line"}`}>
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${who.colour}`}><Icon size={20} aria-hidden /></span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex justify-between gap-4 text-sm text-muted"><span>{text}</span><span className="tabular-nums">{formatStopwatch(seconds)}</span></p>
        <h3 className="font-semibold wrap-break-word">{moment.ai ? sentence(moment.title) : moment.title}</h3>
        {moment.ai && <p className="text-sm text-muted">{moment.ai.model}, {moment.ai.seconds.toFixed(1)} seconds, {formatUsd(moment.ai.costUsd)}</p>}
        {moment.reason && <p className="rounded-control bg-page px-3 py-2 wrap-break-word"><span className="font-semibold">Why: </span>{moment.reason}</p>}
        {moment.result && <p className="wrap-break-word whitespace-pre-wrap">{moment.result}</p>}
        <Codes label="Rule" ids={moment.documents} />
        <Codes label="Evidence" ids={moment.evidence} />
        {moment.unsure.length > 0 && <p className="rounded-control bg-unsure-soft px-3 py-2 text-sm text-unsure">Not sure: {moment.unsure.join("; ")}</p>}
      </div>
    </li>
  );
}

const sentence = (text: string) => text[0]?.toUpperCase() + text.slice(1);
