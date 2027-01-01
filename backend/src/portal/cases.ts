import type { ReleaseJudgement, TheftJudgement } from "../ai/judge.ts";
import { HOLDS_MONEY, type FreezeRow } from "../cases/case-file.ts";
import { bankOfAccount } from "../city/banks.ts";
import type { BankId } from "../city/types.ts";
import { pool } from "../db/pool.ts";
import type { CityClock } from "../runs/clock.ts";
import { runContext } from "../runs/context.ts";
import type { Trace } from "../trace/tracer.ts";
import { notFound } from "./errors.ts";
import { addCorrection, correctionsOf, type NewCorrection } from "./corrections.ts";
import { banksOfCase, doubtsFor, homeBanks, seesAccount, stepFor, type CaseParts, type StepRow } from "./privacy.ts";
import type { CaseDetail, CaseSummary, FreezeView, Me } from "./types.ts";

/** A temporary freeze with less time than this needs attention. */
const ENDS_SOON_MINUTES = 10;

interface CaseRow {
  id: number;
  run_id: number;
  label: string;
  run_label: string;
  run_status: string;
  kind: CaseSummary["kind"];
  title: string;
  summary: string | null;
  outcome: string | null;
  closed_at: Date | null;
  trace: Trace | null;
  judgement: TheftJudgement | ReleaseJudgement | null;
  account_id: string | null;
  owners: Record<string, string>;
  message_to_caller: string | null;
  report_to_bank: string | null;
  message_banks: BankId[];
  freezes: (Omit<FreezeRow, "ends_at"> & { ends_at: string | null })[];
  waits_for_answer: boolean;
  opened_at: string;
  updated_at: string;
  cost: number;
}

const CASES = `
  SELECT c.id, c.run_id, c.city_case_id AS label, r.city_run_id AS run_label, r.status AS run_status, c.kind, c.title, c.summary, c.outcome, c.closed_at,
         c.trace, c.judgement, c.account_id, c.owners, c.message_to_caller, c.report_to_bank,
         (SELECT coalesce(array_agg(DISTINCT m.bank), '{}') FROM messages m WHERE m.case_id = c.id) AS message_banks,
         (SELECT coalesce(json_agg(f), '[]') FROM freezes f WHERE f.case_id = c.id) AS freezes,
         EXISTS (SELECT 1 FROM actions a WHERE a.case_id = c.id AND a.type <> 'WATCH_ACCOUNT' AND a.status IN ('SENDING', 'STARTED', 'UNKNOWN')) AS waits_for_answer,
         coalesce((SELECT min(m.city_time) FROM messages m WHERE m.case_id = c.id), c.opened_at) AS opened_at,
         coalesce((SELECT max(s.city_time) FROM steps s WHERE s.case_id = c.id), c.opened_at) AS updated_at,
         coalesce((SELECT sum(l.cost_usd) FROM llm_calls l WHERE l.case_id = c.id), 0)::float AS cost
  FROM cases c JOIN runs r ON r.id = c.run_id`;

/** The run a page asks for, or the newest one. */
export async function pickRun(asked: string | undefined): Promise<number | undefined> {
  if (asked && /^\d+$/.test(asked)) return Number(asked);
  return (await pool.query<{ id: number }>("SELECT max(id) AS id FROM runs")).rows[0]?.id ?? undefined;
}

export async function listCases(me: Me, runId: number | undefined): Promise<CaseSummary[]> {
  const { rows } = await pool.query<CaseRow>(`${CASES} WHERE c.run_id = $1 ORDER BY c.id DESC`, [runId ?? null]);
  const clock = await clockOf(rows[0]);
  return rows.filter((row) => seesCase(me, row)).map((row) => summarise(me, row, clock));
}

/** The same answer for "not there" and "not yours", so that nobody can find out which cases exist. */
async function findCase(me: Me, id: number): Promise<CaseRow> {
  const row = (await pool.query<CaseRow>(`${CASES} WHERE c.id = $1`, [id])).rows[0];
  if (!row || !seesCase(me, row)) throw notFound();
  return row;
}

export async function correctCase(me: Me, id: number, input: NewCorrection): Promise<CaseDetail> {
  const row = await findCase(me, id);
  await addCorrection(me, { ...row, parts: partsOf(row) }, input);
  return oneCase(me, id);
}

export async function oneCase(me: Me, id: number): Promise<CaseDetail> {
  const row = await findCase(me, id);
  const [steps, messages, links, clock, corrections] = await Promise.all([
    pool.query<StepRow>(
      `SELECT id, message_id, city_time AS "cityTime", created_at AS "realTime", kind, title, reason, result, documents, evidence, unsure, data FROM steps WHERE case_id = $1 ORDER BY id`,
      [id],
    ),
    pool.query<{ id: string; at: string; bank: BankId; name: string; text: string; summary: string }>(
      `SELECT message_id AS id, city_time AS at, bank, customer->>'name' AS name, text, understanding->>'summary' AS summary FROM messages WHERE case_id = $1 ORDER BY city_time`,
      [id],
    ),
    pool.query<CaseRow & { reason: string }>(`SELECT x.*, l.reason FROM case_links l JOIN (${CASES}) x ON x.id = l.other_id WHERE l.case_id = $1 ORDER BY x.id`, [id]),
    clockOf(row),
    correctionsOf(me, id),
  ]);
  const hearsCaller = me.role === "ADMIN" || row.message_banks.includes(me.bank!);
  return {
    ...summarise(me, row, clock),
    steps: steps.rows.map((step) => stepFor(me, step, partsOf(row))).filter((step) => step !== null),
    accounts: accountsOf(me, row),
    transfers: (row.trace?.trail ?? []).map(({ ref, at, from, to, stolenAmount }) => ({ ref, at, from, to, amount: stolenAmount })),
    messages: messages.rows.map(({ name, text, ...message }) => {
      const mayRead = me.role === "ADMIN" || message.bank === me.bank;
      return { ...message, customerName: mayRead ? name : null, text: mayRead ? text : null };
    }),
    freezes: row.freezes.map((freeze) => viewFreeze(freeze, row, clock)),
    linkedCases: links.rows.filter((link) => seesCase(me, link)).map(({ id: otherId, label, reason }) => ({ id: otherId, label, reason })),
    messageToCaller: hearsCaller ? row.message_to_caller : null,
    reportToBank: hearsCaller ? row.report_to_bank : null,
    decisions: decisionsFor(me, row),
    ...corrections,
  };
}

/** What this officer can mark as wrong: decisions about their own customers and accounts. The admin corrects nothing. */
function decisionsFor(me: Me, row: CaseRow): CaseDetail["decisions"] {
  const judgement = row.judgement;
  if (!judgement || me.role === "ADMIN") return [];
  if ("decision" in judgement) return row.account_id && seesAccount(me, row.account_id) ? [{ about: "RELEASE", account: null, text: `${judgement.decision === "RELEASE" ? "Lift" : "Keep"} the freeze on ${row.account_id}` }] : [];
  const theft = homeBanks(partsOf(row)).has(me.bank!) ? [{ about: "THEFT" as const, account: null, text: judgement.theft === "YES" ? "This is a theft" : judgement.theft === "NO" ? "This is not a theft" : "Not sure if this is a theft" }] : [];
  const accounts = judgement.accounts.filter((account) => seesAccount(me, account.account)).map((account) => ({ about: "ACCOUNT" as const, account: account.account, text: `${account.account} is ${account.role.toLowerCase()}` }));
  return [...theft, ...accounts];
}

/** Freezes that our system made, on accounts of this bank. */
export async function listFreezes(me: Me, runId: number | undefined): Promise<FreezeView[]> {
  const { rows } = await pool.query<CaseRow>(`${CASES} WHERE c.run_id = $1 ORDER BY c.id DESC`, [runId ?? null]);
  const clock = await clockOf(rows[0]);
  return rows.flatMap((row) => row.freezes.filter((freeze) => me.role === "ADMIN" || freeze.bank === me.bank).map((freeze) => viewFreeze(freeze, row, clock)));
}

/** Is a document named in a case that this officer may see? */
export async function isNamedInACase(me: Me, documentId: string): Promise<boolean> {
  const { rows } = await pool.query<CaseRow>(`SELECT x.* FROM (${CASES}) x WHERE EXISTS (SELECT 1 FROM steps s WHERE s.case_id = x.id AND $1 = ANY(s.documents))`, [documentId]);
  return rows.some((row) => seesCase(me, row));
}

function partsOf(row: CaseRow): CaseParts {
  return { messageBanks: row.message_banks, trace: row.trace, freezeBanks: row.freezes.map((freeze) => freeze.bank as BankId), accountId: row.account_id };
}

function seesCase(me: Me, row: CaseRow): boolean {
  return me.role === "ADMIN" || (me.bank !== null && banksOfCase(partsOf(row)).includes(me.bank));
}

/** The city's time, if the run is still going. */
async function clockOf(row: Pick<CaseRow, "run_id" | "run_status"> | undefined): Promise<CityClock | undefined> {
  if (row?.run_status !== "RUNNING") return undefined;
  return (await runContext(row.run_id).catch(() => undefined))?.clock;
}

function summarise(me: Me, row: CaseRow, clock: CityClock | undefined): CaseSummary {
  const held = row.freezes.filter((freeze) => HOLDS_MONEY.includes(freeze.status));
  return {
    id: row.id,
    label: row.label,
    runLabel: row.run_label,
    title: row.title,
    kind: row.kind,
    state: row.closed_at ? "CLOSED" : row.waits_for_answer || held.length > 0 ? "WAITING" : "WORKING",
    outcome: row.outcome,
    urgent: row.closed_at ? null : urgentReason(row, clock),
    confidence: confidenceOf(row.judgement),
    unsure: doubtsFor(me, row.judgement?.unsure ?? []),
    banks: banksOfCase(partsOf(row)),
    stolen: row.kind === "THEFT" ? (row.trace?.stolen ?? 0) : 0,
    frozen: held.reduce((sum, freeze) => sum + freeze.amount, 0),
    takenAsCash: row.trace?.takenAsCash ?? 0,
    llmCostUsd: row.cost,
    openedAt: row.opened_at,
    updatedAt: row.updated_at,
  };
}

function urgentReason(row: CaseRow, clock: CityClock | undefined): string | null {
  if (row.freezes.some((freeze) => freeze.status === "UNDER_REVIEW")) return "A rule changed, and a freeze must be confirmed again";
  if (clock && row.freezes.some((freeze) => freeze.status === "ACTIVE" && freeze.kind === "TEMPORARY" && (minutesLeft(freeze.ends_at, clock) ?? 99) < ENDS_SOON_MINUTES)) return "A temporary freeze ends soon";
  const judgement = row.judgement;
  if (judgement && "theft" in judgement && judgement.theft === "YES") {
    const involved = new Set(judgement.accounts.filter((account) => account.role === "INVOLVED").map((account) => account.account));
    const isOpen = row.trace?.accounts.some((account) => involved.has(account.accountId) && account.remaining > frozenOn(row, account.accountId));
    if (isOpen) return "Stolen money is not frozen yet";
  }
  return null;
}

/** A case is only as sure as its least sure decision. */
function confidenceOf(judgement: CaseRow["judgement"]): CaseSummary["confidence"] {
  if (!judgement) return null;
  if ("decision" in judgement) return judgement.confidence;
  if (judgement.theft === "UNSURE") return "UNSURE";
  const all = judgement.accounts.map((account) => (account.role === "UNSURE" ? "UNSURE" : account.confidence));
  return (["UNSURE", "PROBABLE", "SURE"] as const).find((level) => all.includes(level)) ?? null;
}

const frozenOn = (row: CaseRow, accountId: string): number => row.freezes.filter((freeze) => freeze.account_id === accountId && HOLDS_MONEY.includes(freeze.status)).reduce((sum, freeze) => sum + freeze.amount, 0);

function accountsOf(me: Me, row: CaseRow): CaseDetail["accounts"] {
  const trail = row.trace?.trail ?? [];
  const receivers = new Set(trail.map((step) => step.to));
  return [...new Set(trail.flatMap((step) => [step.from, step.to]))].map((id) => ({
    id,
    bank: bankOfAccount(id) ?? "CASH",
    owner: seesAccount(me, id) ? (row.owners[id] ?? null) : null,
    isVictim: !receivers.has(id),
    remaining: row.trace?.accounts.find((account) => account.accountId === id)?.remaining ?? 0,
    frozen: frozenOn(row, id),
  }));
}

function viewFreeze(freeze: CaseRow["freezes"][number], row: CaseRow, clock: CityClock | undefined): FreezeView {
  return {
    id: freeze.freeze_id,
    caseId: row.id,
    accountId: freeze.account_id,
    bank: freeze.bank,
    amount: freeze.amount,
    kind: freeze.kind,
    status: freeze.status,
    minutesLeft: freeze.kind === "TEMPORARY" && HOLDS_MONEY.includes(freeze.status) ? minutesLeft(freeze.ends_at, clock) : null,
  };
}

function minutesLeft(endsAt: string | null, clock: CityClock | undefined): number | null {
  return endsAt && clock ? Math.max(0, Math.round((Date.parse(endsAt) - clock.now().getTime()) / 60_000)) : null;
}
