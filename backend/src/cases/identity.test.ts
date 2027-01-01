import assert from "node:assert/strict";
import { test } from "node:test";
import { failsIdentity, type IdentityCheck } from "./identity.ts";

const now = new Date("2027-01-01T23:30:00+06:00");
const check = (changes: Partial<IdentityCheck>) => failsIdentity({ sentCode: "569847", codeAnswer: "569847", describedActivity: true, simChanged: null, now, ...changes });

test("the right code counts however the caller writes it", () => {
  for (const codeAnswer of ["569847", "code ta 569847", "৫৬৯৮৪৭", "569 847", "5-6-9-8-4-7", "NB-4185 er code 569847"]) assert.equal(check({ codeAnswer }), null, codeAnswer);
});

test("a wrong, longer or missing code fails", () => {
  for (const codeAnswer of ["569848", "15698470", "code ashe nai", "", undefined]) assert.match(check({ codeAnswer }) ?? "", /right code/, String(codeAnswer));
  assert.match(check({ sentCode: undefined }) ?? "", /right code/);
});

test("the right code alone is not enough", () => {
  assert.match(check({ describedActivity: false }) ?? "", /could not describe/);
});

test("after a recent SIM change only knowledge of the account counts", () => {
  const simChanged = "2026-12-31T20:00:00+06:00";
  assert.equal(check({ simChanged, codeAnswer: "no code" }), null);
  assert.match(check({ simChanged, describedActivity: false }) ?? "", /could not describe/);
  assert.match(check({ simChanged: "2026-12-20T20:00:00+06:00", codeAnswer: "no code" }) ?? "", /right code/);
});
