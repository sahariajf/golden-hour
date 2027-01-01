/** What the city answers when a bank is down (503). The bank did nothing then, so the same request can go again. */
export const BANK_UNAVAILABLE = "BANK_UNAVAILABLE";

/** We wait a little longer each time, almost one city minute in all. After that the case looks again by itself. */
const TRY_AGAIN_AFTER_MINUTES = [1 / 16, 1 / 8, 1 / 4, 1 / 2];

export const isBankDown = (error: unknown): boolean => error instanceof Error && (error as { status?: unknown }).status === 503;

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Sends a request, and again while the bank is down. Any other failure, and the last one, goes to the caller. */
export async function sendWhileBankIsDown<T>(send: () => Promise<T>, secondsPerMinute: number, wait = pause): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await send();
    } catch (error) {
      const minutes = TRY_AGAIN_AFTER_MINUTES[attempt];
      if (minutes === undefined || !isBankDown(error)) throw error;
      await wait(minutes * secondsPerMinute * 1000);
    }
  }
}
