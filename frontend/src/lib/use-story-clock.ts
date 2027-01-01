import { useEffect, useState } from "react";
import type { LiveRun, Story } from "./types";

const TICK_MS = 100;
/** So that the last step is on the page when the clock stops. */
const AFTER_THE_END = 0.1;
/** Steps often happen in the same tenth of a second. We show them one after another, so that each can be seen. */
const GAP_MS: Record<number, number> = { 1: 900, 5: 300, 20: 100 };

/** Seconds since the run started, counted on from the last answer of the server. */
function useRunSeconds(now: number, isRunning: boolean): number {
  const [seconds, setSeconds] = useState(now);
  useEffect(() => {
    if (!isRunning) return;
    const start = performance.now();
    const timer = setInterval(() => setSeconds(now + (performance.now() - start) / 1000), TICK_MS);
    return () => clearInterval(timer);
  }, [now, isRunning]);
  return seconds;
}

/**
 * The time at which we look at a story, in seconds since the run started, and how many of its steps are on the page.
 * It follows a run that is going on, or plays the story again from its first message.
 */
export function useStoryClock({ run, now }: LiveRun, { moments, doneAt }: Story) {
  const isRunning = run?.status === "RUNNING";
  const live = useRunSeconds(now, isRunning);
  const first = moments[0]?.at ?? 0;
  const last = (doneAt ?? (isRunning ? live : (moments.at(-1)?.at ?? 0))) + AFTER_THE_END;

  // Null follows the run. A number is a place in the story.
  const [place, setPlace] = useState<number | null>(isRunning && doneAt === null ? null : first);
  const [isPlaying, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const at = Math.min(place ?? live, last);

  const due = moments.filter((moment) => moment.at <= at).length;
  const [shown, setShown] = useState(place === null ? due : 0);
  useEffect(() => {
    if (shown >= due) return;
    const timer = setTimeout(() => setShown(shown + 1), shown === 0 ? 0 : GAP_MS[speed]);
    return () => clearTimeout(timer);
  }, [shown, due, speed]);

  const isOn = place !== null && isPlaying && place < last;
  // The clock waits until every step up to now has been shown.
  const moves = isOn && shown >= due;
  useEffect(() => {
    if (!moves) return;
    const timer = setInterval(() => setPlace((old) => (old === null ? null : Math.min(last, old + (speed * TICK_MS) / 1000))), TICK_MS);
    return () => clearInterval(timer);
  }, [moves, speed, last]);

  function restart() {
    setPlace(first);
    setShown(0);
    setPlaying(true);
  }

  const next = moments[shown];
  return {
    at,
    first,
    shown,
    hasNext: next !== undefined,
    isLive: place === null,
    isPlaying: isOn,
    isOver: doneAt !== null && at >= last && !next,
    speed,
    setSpeed,
    restart,
    toggle: () => (place !== null && place >= last ? restart() : setPlaying(!isPlaying)),
    /** Jumps to the next step and stops there, so that there is time to explain it. */
    toNext: () => {
      if (!next) return;
      setPlace(Math.max(at, next.at));
      setShown(shown + 1);
      setPlaying(false);
    },
  };
}
