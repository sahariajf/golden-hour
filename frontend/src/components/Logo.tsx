/** An hour hand in gold: the time between a theft and the cash. */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 text-xl font-bold text-white">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2.5" opacity="0.5" />
        <path d="M16 3a13 13 0 0 1 13 13" fill="none" stroke="var(--color-gold)" strokeWidth="4" strokeLinecap="round" />
        <path d="M16 9v7l5 3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Golden Hour
    </span>
  );
}
