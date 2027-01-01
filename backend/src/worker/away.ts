/** Something outside us did not answer: a bank, the city or the AI. It is not our fault, and it may pass. */
export class AwayError extends Error {}

/** A fault of our own is tried a few times. */
const MAX_ATTEMPTS = 6;
/** A bank, the city or the AI can be away for minutes. Work that waits for them is tried for about ten minutes, almost a whole run. */
const MAX_ATTEMPTS_WHILE_AWAY = 80;
const LONGEST_WAIT_MS = 8_000;

export function isAway(error: unknown): boolean {
  if (error instanceof AwayError) return true;
  if (!(error instanceof Error)) return false;
  // The city answers 5xx when a bank or the city itself is down, and 429 when we ask too fast.
  const status = (error as { status?: unknown }).status;
  if (typeof status === "number") return status >= 500 || status === 429;
  return error.name === "TimeoutError" || error.name === "AbortError" || (error instanceof TypeError && error.message === "fetch failed");
}

/** How long a failed job waits before it runs again, or null when it has had enough tries. */
export function waitBeforeNextTry(attempts: number, error: unknown): number | null {
  if (attempts >= (isAway(error) ? MAX_ATTEMPTS_WHILE_AWAY : MAX_ATTEMPTS)) return null;
  return Math.min(250 * 2 ** attempts, LONGEST_WAIT_MS);
}
