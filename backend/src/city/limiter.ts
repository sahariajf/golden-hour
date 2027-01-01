/** Lets through at most `perSecond` requests in any second, in the order they came. */
export class RateLimiter {
  #gapMs: number;
  #nextAt = 0;

  constructor(perSecond: number) {
    this.#gapMs = 1000 / perSecond;
  }

  async wait(): Promise<void> {
    const now = Date.now();
    const turn = Math.max(now, this.#nextAt);
    this.#nextAt = turn + this.#gapMs;
    if (turn > now) await new Promise((resolve) => setTimeout(resolve, turn - now));
  }
}
