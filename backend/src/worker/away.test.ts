import assert from "node:assert/strict";
import { test } from "node:test";
import { AwayError, isAway, waitBeforeNextTry } from "./away.ts";

const withStatus = (status: number) => Object.assign(new Error("city"), { status });

test("a bank, the city or the AI that doesn't answer is away", () => {
  for (const status of [429, 500, 503, 504, 529]) assert.equal(isAway(withStatus(status)), true, String(status));
  assert.equal(isAway(new AwayError("The AI could not answer")), true);
  assert.equal(isAway(new TypeError("fetch failed")), true);
  assert.equal(isAway(new DOMException("The operation timed out", "TimeoutError")), true);
});

test("a refusal or a fault of our own is not", () => {
  for (const status of [400, 404, 409]) assert.equal(isAway(withStatus(status)), false, String(status));
  assert.equal(isAway(new Error("Case 7 is missing")), false);
  assert.equal(isAway(new TypeError("Cannot read properties of undefined")), false);
  assert.equal(isAway("text"), false);
});

test("a fault of our own is given up after a few tries", () => {
  const fault = new Error("a bug");
  assert.deepEqual([1, 2, 3, 4, 5].map((attempts) => waitBeforeNextTry(attempts, fault)), [500, 1000, 2000, 4000, 8000]);
  assert.equal(waitBeforeNextTry(6, fault), null);
});

test("work that waits for a bank is tried for about ten minutes", () => {
  const down = withStatus(503);
  const waits = Array.from({ length: 100 }, (_, index) => waitBeforeNextTry(index + 1, down)).filter((wait) => wait !== null);
  assert.equal(Math.max(...waits), 8000);
  const minutes = waits.reduce((sum, wait) => sum + wait, 0) / 60_000;
  assert.ok(minutes > 9 && minutes < 12, `${minutes} minutes`);
  assert.equal(waitBeforeNextTry(80, down), null);
});
