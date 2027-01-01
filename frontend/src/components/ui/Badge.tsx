const tones = {
  neutral: "bg-surface text-muted ring-1 ring-inset ring-line",
  urgent: "bg-urgent-soft text-urgent",
  frozen: "bg-frozen-soft text-frozen",
  lost: "bg-lost-soft text-lost",
  good: "bg-good-soft text-good",
  unsure: "bg-unsure-soft text-unsure",
};

export type Tone = keyof typeof tones;

/** Always holds a word: colour alone never carries the meaning. The corners also fit two lines of text. */
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center gap-2 rounded-[14px] px-3 py-1 text-sm font-medium ${tones[tone]}`}>{children}</span>;
}
