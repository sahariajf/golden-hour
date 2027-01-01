import assert from "node:assert/strict";
import { test } from "node:test";
import { hidePhones } from "./private.ts";

test("hides phone numbers in every usual form", () => {
  for (const phone of ["01712345678", "01712-345678", "+8801712345678", "+880 1712 345678", "8801712-345678", "01XXX-220871", "০১৭১২৩৪৫৬৭৮", "01712 345 678"]) {
    assert.equal(hidePhones(`amar number ${phone}, call den`), "amar number (phone hidden), call den", phone);
  }
});

test("leaves ids, amounts, codes and times alone", () => {
  const text = `{"ref":"TX-7043816","account":"BC-0171","amount":130000,"at":"2027-01-01T23:10:00+06:00","time":1798775069389,"code":"569847","FZ":"FZ-0171234567"}`;
  assert.equal(hidePhones(text), text);
});
