import { useEffect, useState } from "react";
import type { LiveRun, Story } from "./types";

const TICK_MS = 100;
/** So that the last step is on the page when the clock stops. */
const AFTER_THE_END = 0.1;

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
 * The time at which we look at a story, in seconds since the run started.
 * It follows a run that is going on, or plays the story again from its first message.
 */
export function useStoryClock({ run, now }: LiveRun, story: Story) {
  const isRunning = run?.status === "RUNNING";
  const live = useRunSeconds(now, isRunning);
  const first = story.moments[0]?.at ?? 0;
  const last = (story.doneAt ?? (isRunning ? live : (story.moments.at(-1)?.at ?? 0))) + AFTER_THE_END;

  // Null follows the run. A number is a place in the story.
  const [place, setPlace] = useState<number | null>(isRunning && story.doneAt === null ? null : first);
  const [isPlaying, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);

  const moves = place !== null && isPlaying && place < last;
  useEffect(() => {
    if (!moves) return;
    const timer = setInterval(() => setPlace((old) => (old === null ? null : Math.min(last, old + (speed * TICK_MS) / 1000))), TICK_MS);
    return () => clearInterval(timer);
  }, [moves, speed, last]);

  const at = Math.min(place ?? live, last);
  const next = story.moments.find((moment) => moment.at > at);
  return {
    at,
    first,
    next,
    isLive: place === null,
    isPlaying: moves,
    isOver: at >= last && story.doneAt !== null,
    speed,
    setSpeed,
    toggle: () => {
      if (place !== null && place >= last) setPlace(first);
      setPlaying(place !== null && place >= last ? true : !isPlaying);
    },
    restart: () => {
      setPlace(first);
      setPlaying(true);
    },
    /** Jumps to the next step and stops there, so that there is time to explain it. */
    toNext: () => {
      if (!next) return;
      setPlace(next.at);
      setPlaying(false);
    },
  };
}
