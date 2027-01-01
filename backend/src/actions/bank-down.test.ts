import assert from "node:assert/strict";
import { test } from "node:test";
import { sendWhileBankIsDown } from "./bank-down.ts";

const answer = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

/** A bank that fails with these answers, one after the other, and then works. */
function bank(failures: number[]) {
  const waits: number[] = [];
  let calls = 0;
  const send = async () => {
    const status = failures[calls++];
    if (status !== undefined) throw answer(status);
    return "started";
  };
  return { send, waits, wait: async (ms: number) => void waits.push(ms), calls: () => calls };
}

test("sends again while the bank is down, and waits a little longer each time", async () => {
  const neon = bank([503, 503]);
  assert.equal(await sendWhileBankIsDown(neon.send, 9, neon.wait), "started");
  assert.equal(neon.calls(), 3);
  assert.deepEqual(neon.waits, [562.5, 1125]);
});

test("all tries together take less than one city minute", async () => {
  const neon = bank([503, 503, 503, 503, 503, 503]);
  await assert.rejects(sendWhileBankIsDown(neon.send, 9, neon.wait), { status: 503 });
  assert.equal(neon.calls(), 5);
  assert.ok(neon.waits.reduce((sum, ms) => sum + ms, 0) < 9000);
});

test("never repeats a request that may have worked, or that the bank refused", async () => {
  for (const status of [504, 409, 400]) {
    const neon = bank([status]);
    await assert.rejects(sendWhileBankIsDown(neon.send, 9, neon.wait), { status });
    assert.equal(neon.calls(), 1, String(status));
  }
});
