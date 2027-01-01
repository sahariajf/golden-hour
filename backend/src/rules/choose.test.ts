import assert from "node:assert/strict";
import { test } from "node:test";
import { channelAt, isBeingRead, missingEvidence, rulesInForce } from "./choose.ts";
import type { DocumentReading, ReadDocument, Rule } from "./types.ts";

const rule = (cite: string, change: Partial<Rule> = {}): Rule => ({
  action: "FREEZE", freeze_kind: "PERMANENT", evidence: [{ kind: "TRACE", above_amount: null }], max_per_request: null, one_request_per_account: false, duration_minutes: null, cite, condition: "", quote: "", ...change,
});
const document = (id: string, issuer: string, effective: string, reading: Partial<DocumentReading>, change: Partial<ReadDocument> = {}): ReadDocument => ({
  id, issuer, title: id, effective, replaces: null, reading: { summary: "", rules: [], night_channel: null, ends_rules_of: [], usual_activity: [], ...reading }, ...change,
});
const ids = (documents: ReadDocument[], withdrawn: string[] = [], bank = "NEON") => rulesInForce(documents, bank, "FREEZE", "2027-01-01", new Set(withdrawn)).map((item) => item.documentId);

test("ignores other issuers, other banks and documents that are not in force yet", () => {
  const documents = [
    document("FAKE", "Some Council", "2026-12-28", { rules: [rule("FAKE")] }),
    document("OTHER", "SKY", "2026-01-01", { rules: [rule("OTHER")] }),
    document("LATER", "NEON", "2027-02-01", { rules: [rule("LATER")] }),
    document("GOOD", "NEON", "2026-02-01", { rules: [rule("GOOD")] }),
  ];
  assert.deepEqual(ids(documents), ["GOOD"]);
});

test("a circular wins over a later manual, and replaced or withdrawn documents are out", () => {
  const documents = [
    document("M-NEW", "NEON", "2026-09-01", { rules: [rule("M-NEW")] }, { replaces: "M-OLD" }),
    document("M-OLD", "NEON", "2026-01-01", { rules: [rule("M-OLD")] }),
    document("X-C01", "NEON", "2026-05-01", { rules: [rule("X-C01")] }),
  ];
  assert.deepEqual(ids(documents), ["X-C01", "M-NEW"]);
  assert.deepEqual(ids(documents, ["X-C01"]), ["M-NEW"]);
});

test("a circular can end one part of a manual and leave the rest", () => {
  const manual = document("M", "NEON", "2026-01-01", { rules: [rule("M"), rule("M", { action: "RELEASE" })] });
  const circular = document("N-C1", "NEON", "2026-06-01", { rules: [rule("N-C1")], ends_rules_of: [{ document: "M", actions: ["FREEZE"] }] });
  assert.deepEqual(ids([manual, circular]), ["N-C1"]);
  assert.equal(rulesInForce([manual, circular], "NEON", "RELEASE", "2027-01-01", new Set()).length, 1);
});

test("asks for a police report only above the amount", () => {
  const police = rule("M", { evidence: [{ kind: "TRACE", above_amount: null }, { kind: "POLICE_REPORT", above_amount: 25_000 }] });
  assert.deepEqual(missingEvidence(police, 25_000, new Set(["TRACE"])), []);
  assert.deepEqual(missingEvidence(police, 25_001, new Set(["TRACE"])), ["POLICE_REPORT"]);
});

test("the night channel works over midnight", () => {
  const documents = [document("C", "OHB", "2026-01-01", { night_channel: { channel: "NIGHT", from: "23:30", to: "06:00" } })];
  const at = (time: string) => channelAt(documents, "OHB", "2027-01-01", time, new Set());
  assert.deepEqual([at("23:29"), at("23:30"), at("02:00"), at("06:00")], [undefined, "NIGHT", "NIGHT", undefined]);
});

test("while a replaced document is being read, only its own bank waits, or all banks for a city document", () => {
  assert.equal(isBeingRead(new Set(["NEON"]), "NEON"), true);
  assert.equal(isBeingRead(new Set(["NEON"]), "DOEL"), false);
  assert.equal(isBeingRead(new Set(["CITY"]), "DOEL"), true);
  assert.equal(isBeingRead(new Set(), "NEON"), false);
});
