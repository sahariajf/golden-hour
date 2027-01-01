import assert from "node:assert/strict";
import { test } from "node:test";
import { callerToAsk, wasAsked } from "./callers.ts";
import type { CaseFile } from "./case-file.ts";

const message = (message_id: string, accounts: string[], own_account: boolean) => ({ message_id, customer: { accounts }, understanding: { own_account } });
const asked = (message_id: string) => ({ type: "ASK_CALLER", status: "FINISHED", request: { type: "ASK_CALLER", info: "POLICE_REPORT", message_id }, result: { status: "NONE" } });
const caseWith = (parts: object) => ({ messages: [], evidence: [], actions: [], trace: null, ...parts }) as unknown as CaseFile;

const daughter = message("MSG-1", ["BC-7"], false);
const mother = message("MSG-2", ["BC-1"], true);
const trace = { trail: [{ from: "BC-1", to: "NB-9" }] };

test("asks the owner of the stolen money, also if somebody else wrote first", () => {
  assert.equal(callerToAsk(caseWith({ messages: [daughter, mother], trace })).message_id, "MSG-2");
  assert.equal(callerToAsk(caseWith({ messages: [daughter, mother] })).message_id, "MSG-2");
  assert.equal(callerToAsk(caseWith({ messages: [daughter], trace })).message_id, "MSG-1");
});

test("asks the owner again after another caller didn't have it", () => {
  const actions = [asked("MSG-1")];
  assert.equal(wasAsked(caseWith({ messages: [daughter], actions }), "POLICE_REPORT"), true);
  assert.equal(wasAsked(caseWith({ messages: [daughter, mother], actions, trace }), "POLICE_REPORT"), false);
  assert.equal(wasAsked(caseWith({ messages: [daughter, mother], actions, trace, evidence: [{ info: "POLICE_REPORT" }] }), "POLICE_REPORT"), true);
});
