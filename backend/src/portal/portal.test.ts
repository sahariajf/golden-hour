/** Needs an empty PostgreSQL database in TEST_DATABASE_URL. Without one, these tests are skipped. */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

let server: FastifyInstance;
let pool: typeof import("../db/pool.ts").pool;
const cookies: Record<string, string> = {};

async function call(who: string, method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: object) {
  const answer = await server.inject({ method, url: `/api${path}`, payload: body, headers: cookies[who] ? { cookie: cookies[who] } : {} });
  const set = answer.headers["set-cookie"];
  if (typeof set === "string" && !path.includes("logout")) cookies[who] = set.split(";")[0]!;
  return { status: answer.statusCode, body: answer.body ? answer.json() : undefined, text: answer.body };
}

before(async () => {
  if (!url) return;
  Object.assign(process.env, { DATABASE_URL: url, CITY_URL: "http://127.0.0.1:1", CITY_KEY: "test", ADMIN_EMAIL: "admin@golden.test", ADMIN_PASSWORD: "admin-password" });
  ({ pool } = await import("../db/pool.ts"));
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  await (await import("../db/migrate.ts")).migrate();
  await (await import("./accounts.ts")).createFirstAdmin();
  server = (await import("../events/server.ts")).buildServer();
  await seed();
});
after(async () => {
  await server?.close();
  await pool?.end();
});

/** A victim at BCB. The money went over BC-2 to NB-9 (frozen) and DW-5. SKY has nothing to do with it. */
async function seed(): Promise<void> {
  const trail = [
    { ref: "TX-1", at: "2027-01-01T23:01:00+06:00", from: "BC-1", to: "BC-2", toBank: "BCB", stolenAmount: 85_000 },
    { ref: "TX-2", at: "2027-01-01T23:04:00+06:00", from: "BC-2", to: "NB-9", toBank: "NEON", stolenAmount: 50_000 },
    { ref: "TX-3", at: "2027-01-01T23:05:00+06:00", from: "BC-2", to: "DW-5", toBank: "DOEL", stolenAmount: 35_000 },
  ];
  const trace = { stolen: 85_000, takenAsCash: 0, trail, accounts: [{ accountId: "NB-9", bank: "NEON", received: 50_000, remaining: 50_000, arrivals: [] }, { accountId: "DW-5", bank: "DOEL", received: 35_000, remaining: 35_000, arrivals: [] }] };
  const judgement = { theft: "YES", theft_reason: "victim reason", ask_how_it_happened: false, unsure: ["Nobody knows NB-9 well"], accounts: [{ account: "NB-9", role: "INVOLVED", confidence: "SURE", reason: "neon secret" }, { account: "DW-5", role: "INVOLVED", confidence: "PROBABLE", reason: "doel secret" }] };
  await pool.query("INSERT INTO runs (city_url, city_run_id, status) VALUES ('x', 'R-1', 'ENDED')");
  await pool.query("INSERT INTO cases (run_id, city_case_id, kind, title, theft_refs, trace, judgement, owners, message_to_caller, report_to_bank) VALUES (1, 'K-1', 'THEFT', 'A theft', '{TX-1}', $1, $2, $3, 'letter to the victim', 'report')", [trace, judgement, { "BC-1": "Victim Name", "NB-9": "Neon Owner", "DW-5": "Doel Owner" }]);
  await pool.query("INSERT INTO messages (run_id, message_id, case_id, bank, customer, text, attachments, city_time, understanding) VALUES (1, 'MSG-1', 1, 'BCB', $1, 'private words', '[]', now(), $2)", [{ id: "C-1", name: "Victim Name", accounts: ["BC-1"] }, { summary: "A customer reports a theft" }]);
  await pool.query("INSERT INTO freezes (run_id, freeze_id, case_id, account_id, bank, amount, kind, status, basis) VALUES (1, 'FZ-1', 1, 'NB-9', 'NEON', 50000, 'PERMANENT', 'ACTIVE', 'NB-M03')");
  const step = (title: string, result: string | null, reason: string | null, data: object | null) => pool.query("INSERT INTO steps (run_id, case_id, kind, title, result, reason, data, evidence) VALUES (1, 1, 'DECISION', $1, $2, $3, $4, $5)", [title, result, reason, data, data && "seen_on" in data ? ["TX-77"] : []]);
  await step("Decided: this is a theft", "NB-9 is involved (sure): neon secret\nDW-5 is involved (probable): doel secret", "victim reason", { judgement: "THEFT" });
  await step("The caller answered: how it happened", "private answer", null, null);
  await step("Asked NEON to freeze 50000 Tk on NB-9", null, "neon secret Rule: a trace is needed", { request: { type: "REQUEST_FREEZE", account_id: "NB-9" } });
  await step("700 Tk left NB-9", "To NB-3, ordinary payment", null, { seen_on: "NB-9" });
}

const officers = { bcb: "BCB", neon: "NEON", doel: "DOEL", sky: "SKY" } as const;

test("nobody gets in without signing in, and a new officer waits for approval", options, async () => {
  assert.equal((await call("nobody", "GET", "/cases")).status, 401);
  assert.equal((await call("nobody", "GET", "/admin/banks")).status, 401);
  for (const [name, bank] of Object.entries(officers)) {
    const me = await call(name, "POST", "/auth/signup", { name, email: `${name.toUpperCase()}@Bank.test`, password: "long-enough", bank });
    assert.deepEqual([me.status, me.body.access, me.body.email], [200, "PENDING", `${name}@bank.test`]);
    for (const path of ["/cases", "/cases/1", "/freezes", "/notices", "/documents", "/runs", "/answers"]) {
      const answer = await call(name, "GET", path);
      assert.deepEqual([path, answer.status, answer.body.error], [path, 403, "PENDING"]);
    }
  }
  assert.equal((await call("again", "POST", "/auth/signup", { name: "x", email: "neon@bank.test", password: "long-enough", bank: "SKY" })).status, 409);
});

test("only the admin approves, and a wrong password opens nothing", options, async () => {
  assert.equal((await call("admin", "POST", "/auth/login", { email: "admin@golden.test", password: "wrong" })).status, 401);
  assert.equal((await call("admin", "POST", "/auth/login", { email: "admin@golden.test", password: "admin-password" })).body.role, "ADMIN");
  const { body } = await call("admin", "GET", "/admin/banks");
  for (const bank of body.items) for (const officer of bank.officers) assert.equal((await call("admin", "POST", `/admin/officers/${officer.id}/approve`)).status, 204);
  assert.equal((await call("neon", "GET", "/auth/me")).body.access, "ACTIVE");
  for (const path of ["/admin/banks", "/admin/overview"]) assert.equal((await call("neon", "GET", path)).status, 403);
  assert.equal((await call("neon", "POST", "/admin/banks/BCB/suspend")).status, 403);
});

test("a bank sees only cases that concern it", options, async () => {
  for (const name of ["bcb", "neon", "doel"]) assert.equal((await call(name, "GET", "/cases?run=1")).body.items.length, 1);
  assert.deepEqual((await call("sky", "GET", "/cases?run=1")).body.items, []);
  assert.equal((await call("sky", "GET", "/cases/1")).status, 404);
  assert.deepEqual((await call("sky", "GET", "/freezes?run=1")).body.items, []);
  assert.deepEqual((await call("doel", "GET", "/freezes?run=1")).body.items, []);
  assert.equal((await call("neon", "GET", "/freezes?run=1")).body.items.length, 1);
});

test("in a shared case, each bank sees its own secrets only", options, async () => {
  const see = async (name: string) => (await call(name, "GET", "/cases/1")).text;
  const [bcb, neon, doel, admin] = [await see("bcb"), await see("neon"), await see("doel"), await see("admin")];
  const check = (secret: string, who: Record<string, boolean>) => {
    for (const [name, text] of Object.entries({ bcb, neon, doel, admin })) assert.equal(text.includes(secret), who[name], `${name} and "${secret}"`);
  };
  check("private words", { bcb: true, neon: false, doel: false, admin: true });
  check("private answer", { bcb: true, neon: false, doel: false, admin: true });
  check("Victim Name", { bcb: true, neon: false, doel: false, admin: true });
  check("victim reason", { bcb: true, neon: false, doel: false, admin: true });
  check("letter to the victim", { bcb: true, neon: false, doel: false, admin: true });
  check("neon secret", { bcb: false, neon: true, doel: false, admin: true });
  check("Neon Owner", { bcb: false, neon: true, doel: false, admin: true });
  check("ordinary payment", { bcb: false, neon: true, doel: false, admin: true });
  check("doel secret", { bcb: false, neon: false, doel: true, admin: true });
  check("Nobody knows NB-9 well", { bcb: false, neon: true, doel: false, admin: true });
  check("Rule: a trace is needed", { bcb: true, neon: true, doel: true, admin: true });
});

test("an officer corrects only decisions about their own bank, and other banks don't read it", options, async () => {
  const correct = (who: string, body: object) => call(who, "POST", "/cases/1/corrections", body);
  const reason = "NB-9 is the shop of our oldest customer, secret note";
  assert.equal((await correct("sky", { about: "THEFT", reason })).status, 404);
  assert.equal((await correct("doel", { about: "ACCOUNT", account: "NB-9", reason })).status, 400);
  assert.equal((await correct("doel", { about: "THEFT", reason })).status, 400);
  assert.equal((await correct("neon", { about: "ACCOUNT", account: "NB-9", reason: "wrong" })).status, 400);
  assert.equal((await correct("admin", { about: "THEFT", reason })).status, 403);

  const made = await correct("neon", { about: "ACCOUNT", account: "NB-9", reason });
  assert.equal(made.status, 201);
  assert.match(made.body.corrections[0].weDecided, /involved \(sure\): neon secret/);
  const see = async (who: string) => (await call(who, "GET", "/cases/1")).text.includes("secret note");
  assert.deepEqual([await see("neon"), await see("admin"), await see("bcb"), await see("doel")], [true, true, false, false]);

  const { correctionsFor, saveUses } = await import("../corrections/store.ts");
  assert.equal((await correctionsFor(99, ["DOEL", "BCB"], ["ACCOUNT"])).length, 0, "a bank can't teach us about another bank's cases");
  const given = await correctionsFor(99, ["NEON"], ["ACCOUNT"]);
  assert.equal(given[0]?.officer_says, reason);
  assert.equal((await saveUses(1, given, [{ id: 12345, how: "made up by the AI" }])).length, 0);
});

test("what each officer can mark as wrong", options, async () => {
  const decisions = async (who: string) => (await call(who, "GET", "/cases/1")).body.decisions.map((item: { about: string; account: string | null }) => item.account ?? item.about);
  assert.deepEqual([await decisions("bcb"), await decisions("neon"), await decisions("doel"), await decisions("admin")], [["THEFT"], ["NB-9"], ["DW-5"], []]);
});

test("links victims whose money went through the same account, but not customers of an honest shop", options, async () => {
  const add = async (label: string, accounts: string[], roles: [string, string][]) => {
    const trace = { stolen: 1, takenAsCash: 0, trail: accounts.map((to) => ({ ref: `TX-${label}-${to}`, at: "2027-01-01T23:00:00+06:00", from: "BC-500", to, stolenAmount: 1 })), accounts: accounts.map((accountId) => ({ accountId, remaining: 0 })) };
    const judgement = { theft: "YES", unsure: [], accounts: roles.map(([account, role]) => ({ account, role, confidence: "SURE", reason: "" })) };
    return (await pool.query("INSERT INTO cases (run_id, city_case_id, kind, title, trace, judgement) VALUES (1, $1, 'THEFT', 'x', $2, $3) RETURNING id", [label, trace, judgement])).rows[0].id as number;
  };
  const first = await add("K-10", ["DW-70", "DW-71"], [["DW-71", "INVOLVED"]]);
  const second = await add("K-11", ["DW-70", "BC-99"], [["BC-99", "HONEST"]]);
  const third = await add("K-12", ["BC-99"], [["BC-99", "HONEST"]]);
  const { linkVictims } = await import("../cases/links.ts");
  assert.deepEqual(await linkVictims(second), [{ otherLabel: "K-10", reason: "Stolen money of both cases went to DW-70" }]);
  assert.deepEqual(await linkVictims(second), [], "the same link is not made twice");
  assert.deepEqual(await linkVictims(third), []);
  assert.deepEqual((await call("doel", "GET", `/cases/${first}`)).body.linkedCases, [{ id: second, label: "K-11", reason: "Stolen money of both cases went to DW-70" }]);
});

test("only the admin sees a run as it happened, with each step at its real second", options, async () => {
  assert.equal((await call("bcb", "GET", "/admin/live?run=1")).status, 403);
  assert.equal((await call("bcb", "POST", "/admin/practice", { problem: "test-1" })).status, 403);
  const start = new Date("2027-01-01T12:00:00Z");
  const later = (seconds: number) => new Date(start.getTime() + seconds * 1000);
  const runId = (await pool.query("INSERT INTO runs (city_url, city_run_id, status, seconds_per_minute) VALUES ('x', 'R-9', 'ENDED', 9) RETURNING id")).rows[0].id as number;
  const event = (n: number, kind: string, seconds: number, payload: object) => pool.query("INSERT INTO events (run_id, n, kind, city_time, payload, received_at) VALUES ($1, $2, $3, $4, $5, $6)", [runId, n, kind, start, payload, later(seconds)]);
  await event(1, "RUN_STARTED", 0, {});
  await event(2, "MESSAGE", 10, { id: "MSG-9" });
  await pool.query("INSERT INTO messages (run_id, message_id, bank, customer, text, attachments, city_time, reply) VALUES ($1, 'MSG-9', 'BCB', $2, 'call me on 01712-345678', '[]', $3, 'ok')", [runId, { name: "A Customer", accounts: [] }, start]);
  await pool.query("INSERT INTO llm_calls (run_id, message_id, purpose, model, input_tokens, output_tokens, cost_usd, duration_ms, created_at) VALUES ($1, 'MSG-9', 'understand a message', 'm', 1, 1, 0.01, 2000, $2)", [runId, later(13)]);
  await pool.query("INSERT INTO steps (run_id, message_id, kind, title, created_at) VALUES ($1, 'MSG-9', 'DECISION', 'Answered a question', $2)", [runId, later(15)]);
  const { body, text } = await call("admin", "GET", `/admin/live?run=${runId}`);
  assert.deepEqual(body.stories[0].moments.map((moment: { kind: string; at: number }) => [moment.kind, moment.at]), [["MESSAGE", 10], ["AI", 11], ["DECISION", 15]]);
  assert.equal(body.stories[0].doneAt, 15);
  assert.ok(!text.includes("345678"), "a phone number is hidden");
  assert.equal((await call("admin", "POST", "/admin/practice", { problem: "test-1" })).body.error, "NOT_POSSIBLE");
});

test("a suspended bank is out at once, and back after it is restored", options, async () => {
  await call("admin", "POST", "/admin/banks/NEON/suspend");
  const locked = await call("neon", "GET", "/cases");
  assert.deepEqual([locked.status, locked.body.error], [403, "SUSPENDED"]);
  assert.equal((await call("bcb", "GET", "/cases")).status, 200);
  await call("admin", "POST", "/admin/banks/NEON/restore");
  assert.equal((await call("neon", "GET", "/cases")).status, 200);
});

test("nobody can read or change a notice of another bank", options, async () => {
  const made = await call("neon", "POST", "/notices", { title: "Hours", text: "We close at 2 PM" });
  assert.equal(made.status, 201);
  const path = `/notices/${made.body.id}`;
  assert.deepEqual((await call("doel", "GET", "/notices")).body.items, []);
  assert.equal((await call("doel", "PUT", path, { title: "x", text: "y" })).status, 404);
  assert.equal((await call("doel", "DELETE", path)).status, 404);
  assert.equal((await call("neon", "PUT", path, { title: "Hours", text: "We close at 3 PM" })).body.text, "We close at 3 PM");
  assert.equal((await call("neon", "DELETE", path)).status, 204);
  assert.equal((await call("neon", "POST", "/notices", { title: "", text: "x" })).status, 400);
});

test("signing out ends the session, and guessing is stopped", options, async () => {
  await call("sky", "POST", "/auth/logout");
  assert.equal((await call("sky", "GET", "/auth/me")).status, 401);
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await call("guesser", "POST", "/auth/login", { email: "bcb@bank.test", password: `guess-${i}` })).status;
  assert.equal(last, 429);
});
