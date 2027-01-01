import { Brain, Cpu, Landmark, Snowflake, UserRound, type LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { formatTaka } from "@/lib/format";
import type { Moment, Story } from "@/lib/types";

type Actor = "CUSTOMER" | "CODE" | "AI" | "BANK";

const PLACE: Record<Actor, { x: number; y: number }> = {
  CUSTOMER: { x: 75, y: 150 },
  CODE: { x: 235, y: 150 },
  AI: { x: 235, y: 42 },
  BANK: { x: 395, y: 150 },
};
const LINES: [Actor, Actor][] = [["CUSTOMER", "CODE"], ["CODE", "AI"], ["CODE", "BANK"]];

/** Who hands something to whom in this step. */
function wayOf({ kind, partner, action }: Moment): [Actor, Actor] {
  const other = partner ?? "BANK";
  if (kind === "MESSAGE") return ["CUSTOMER", "CODE"];
  if (kind === "AI") return ["CODE", "AI"];
  if (kind === "DECISION" || action === "READ") return ["AI", "CODE"];
  if (kind === "ACTION") return ["CODE", other];
  return [other, "CODE"];
}

/** Questions that are still open. Watching an account answers at once, so it doesn't count. */
function openWith(shown: Moment[], partner: Moment["partner"]): number {
  const count = (kind: Moment["kind"]) => shown.filter((m) => m.kind === kind && m.partner === partner && m.action !== "WATCH_ACCOUNT" && (partner === "BANK" || m.action === "ASK_CALLER" || m.kind === "RESULT")).length;
  return Math.max(0, count("ACTION") - count("RESULT") - count("ERROR"));
}

/** A picture of the step that happens now: a gold dot carries it from one to the other. */
export function StoryStage({ story, shown }: { story: Story; shown: Moment[] }) {
  const moment = shown.at(-1);
  const way = moment && wayOf(moment);
  const frozen = shown.reduce((sum, m) => sum + m.frozen, 0);
  // The money of one case is often frozen at more than one bank.
  const holders = [...new Set(shown.filter((m) => m.frozen > 0).map((m) => m.bank))];
  const bank = frozen > 0 ? holders.join(", ") : (shown.findLast((m) => m.bank)?.bank ?? story.bank);
  const isBankBusy = openWith(shown, "BANK") > 0;
  const isAsked = openWith(shown, "CUSTOMER") > 0;

  const actors: { id: Actor; name: string; icon: LucideIcon; note: string }[] = [
    { id: "CUSTOMER", name: "Customer", icon: UserRound, note: isAsked ? "We wait for an answer" : story.customerName },
    { id: "AI", name: "AI", icon: Brain, note: "Reads and judges" },
    { id: "CODE", name: "Our code", icon: Cpu, note: "Checks rules and acts" },
    { id: "BANK", name: bank, icon: frozen > 0 ? Snowflake : Landmark, note: frozen > 0 ? `${formatTaka(frozen)} frozen` : isBankBusy ? "The bank is working" : "Bank" },
  ];
  const isBusy = (id: Actor) => (id === "BANK" && isBankBusy) || (id === "CUSTOMER" && isAsked) || (id === "AI" && moment?.kind === "AI");

  return (
    <svg viewBox="0 0 470 222" className="mx-auto w-full max-w-xl" aria-hidden>
      {LINES.map(([from, to]) => {
        const isUsed = way?.includes(from) && way.includes(to);
        return (
          <line
            key={from + to} x1={PLACE[from].x} y1={PLACE[from].y} x2={PLACE[to].x} y2={PLACE[to].y}
            stroke={isUsed ? "var(--color-gold)" : "white"} strokeOpacity={isUsed ? 1 : 0.3} strokeWidth="2" strokeDasharray="6 8"
          />
        );
      })}
      {actors.map(({ id, name, icon: Icon, note }) => {
        const { x, y } = PLACE[id];
        const isActive = way?.includes(id);
        const isFrozen = id === "BANK" && frozen > 0;
        // The AI stands above the line to our code, so its name goes to the side.
        const label = id === "AI" ? { x: x + 42, y: y - 2, anchor: "start" as const } : { x, y: y + 48, anchor: "middle" as const };
        return (
          <g key={id}>
            {isBusy(id) && <circle cx={x} cy={y} r="30" fill="none" stroke={isFrozen ? "var(--color-frozen-line)" : "var(--color-gold)"} strokeWidth="2" className="wait-ring" />}
            <circle
              cx={x} cy={y} r="30" strokeWidth="2.5" fill={isFrozen ? "var(--color-frozen)" : "var(--color-dusk-raised)"}
              stroke={isFrozen ? "var(--color-frozen-line)" : isActive ? "var(--color-gold)" : "white"} strokeOpacity={isActive || isFrozen ? 1 : 0.4}
              className="transition-[fill,stroke] duration-500"
            />
            <Icon x={x - 14} y={y - 14} size={28} color={isActive && !isFrozen ? "var(--color-gold)" : "white"} />
            <text x={label.x} y={label.y} textAnchor={label.anchor} fill="white" fontSize="16" fontWeight="600">{name}</text>
            <text x={label.x} y={label.y + 18} textAnchor={label.anchor} fill="white" fillOpacity="0.8" fontSize="14">{note}</text>
          </g>
        );
      })}
      {moment && way && (
        <circle
          key={moment.id} r="9" fill="var(--color-gold)" className="carry"
          style={{ "--from": `${PLACE[way[0]].x}px, ${PLACE[way[0]].y}px`, "--to": `${PLACE[way[1]].x}px, ${PLACE[way[1]].y}px` } as CSSProperties}
        />
      )}
    </svg>
  );
}
