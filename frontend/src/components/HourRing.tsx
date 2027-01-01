import { formatTaka } from "@/lib/format";
import type { Freeze } from "@/lib/types";

/** A temporary freeze lasts 30 city minutes, so at 10 it is nearly over. */
const FULL = 30;
export const ENDS_SOON = 10;

/** The golden hour itself: the gold runs out with the time. The words beside it must say the same. */
export function HourRing({ minutes, size = 40 }: { minutes: number; size?: number }) {
  const left = Math.min(1, Math.max(0, minutes / FULL));
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className="shrink-0" aria-hidden>
      <circle cx="24" cy="24" r="24" fill="var(--color-dusk)" />
      <circle cx="24" cy="24" r="18" fill="none" stroke="white" strokeOpacity="0.2" strokeWidth="5" />
      {left > 0 && (
        <circle
          cx="24" cy="24" r="18" fill="none" stroke="var(--color-gold)" strokeWidth="5" strokeLinecap="round"
          pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - left} transform="rotate(-90 24 24)"
          className="transition-[stroke-dashoffset] duration-700"
        />
      )}
      <text x="24" y="24" dy="0.36em" textAnchor="middle" fill="white" fontSize="17" fontWeight="700">{minutes}</text>
    </svg>
  );
}

/** Says in plain words which money is held only for now. The freeze that ends first counts. */
export function GoldenHour({ freezes }: { freezes: Freeze[] }) {
  const next = freezes
    .filter((f) => f.kind === "TEMPORARY" && f.status === "ACTIVE")
    .reduce<{ freeze: Freeze; minutes: number } | null>((first, freeze) => {
      const minutes = freeze.minutesLeft;
      return minutes === null || (first && first.minutes <= minutes) ? first : { freeze, minutes };
    }, null);
  if (!next) return null;

  const { freeze, minutes } = next;
  return (
    <div className="flex items-center gap-4 self-start rounded-panel bg-dusk p-4 pr-6 text-white">
      <HourRing minutes={minutes} size={64} />
      <div>
        <p className="text-lg font-semibold">
          {formatTaka(freeze.amount)} is held for {minutes} more city {minutes === 1 ? "minute" : "minutes"}
        </p>
        <p className="text-white/80">
          Account {freeze.accountId} at {freeze.bank}. After that the money can move again, unless the freeze is made permanent.
        </p>
      </div>
    </div>
  );
}
