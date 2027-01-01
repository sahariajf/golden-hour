import { pool } from "../db/pool.ts";
import { notFound } from "./errors.ts";
import { listCases } from "./cases.ts";
import type { Me } from "./types.ts";

const SHOWN = 40;

/** What is going on across all banks, and what failed. */
export async function overview(me: Me, runId: number | undefined) {
  const [cases, failures, activity, costs] = await Promise.all([
    listCases(me, runId),
    pool.query(
      `SELECT id, city_time AS at, title AS what, coalesce(result, reason, '') AS error, case_id AS "caseId" FROM steps WHERE run_id = $1 AND kind = 'ERROR'
       UNION ALL
       SELECT -id, coalesce(ended_at, created_at), 'Our own work failed: ' || lower(replace(kind, '_', ' ')), coalesce(last_error, ''),
              (payload->>'caseId')::bigint FROM jobs WHERE run_id = $1 AND status = 'FAILED'
       ORDER BY at DESC LIMIT ${SHOWN}`,
      [runId ?? null],
    ),
    pool.query<{ id: number; at: string; title: string; caseId: number | null; messageBank: string | null }>(
      `SELECT s.id, s.city_time AS at, s.title, s.case_id AS "caseId", m.bank AS "messageBank"
       FROM steps s LEFT JOIN messages m ON m.run_id = s.run_id AND m.message_id = s.message_id
       WHERE s.run_id = $1 AND s.kind IN ('EVENT', 'DECISION', 'ACTION') ORDER BY s.id DESC LIMIT ${SHOWN}`,
      [runId ?? null],
    ),
    pool.query<{ run: number; all: number; preparation: number }>(
      `SELECT coalesce(sum(cost_usd) FILTER (WHERE run_id = $1), 0)::float AS run, coalesce(sum(cost_usd), 0)::float AS all,
              coalesce(sum(cost_usd) FILTER (WHERE run_id IS NULL), 0)::float AS preparation FROM llm_calls`,
      [runId ?? null],
    ),
  ]);
  const banksOf = new Map(cases.map((item) => [item.id, item.banks as string[]]));
  return {
    openCases: cases.filter((item) => item.state !== "CLOSED").length,
    closedCases: cases.filter((item) => item.state === "CLOSED").length,
    llmCostUsd: costs.rows[0]!.run,
    /** All runs, and reading the bank documents once. */
    llmCostAllUsd: costs.rows[0]!.all,
    llmCostPreparationUsd: costs.rows[0]!.preparation,
    failures: failures.rows,
    activity: activity.rows.map(({ messageBank, ...item }) => ({ ...item, banks: (item.caseId && banksOf.get(item.caseId)) || (messageBank ? [messageBank] : []) })),
  };
}

export async function listBanks() {
  const { rows } = await pool.query(
    `SELECT b.id, b.name, b.suspended_at IS NOT NULL AS suspended,
            coalesce(json_agg(json_build_object('id', u.id, 'name', u.name, 'email', u.email,
              'access', CASE WHEN u.approved_at IS NULL THEN 'PENDING' WHEN b.suspended_at IS NOT NULL THEN 'SUSPENDED' ELSE 'ACTIVE' END) ORDER BY u.id)
              FILTER (WHERE u.id IS NOT NULL), '[]') AS officers
     FROM banks b LEFT JOIN users u ON u.bank = b.id GROUP BY b.id ORDER BY b.id`,
  );
  return rows;
}

export async function approveOfficer(id: number): Promise<void> {
  const { rowCount } = await pool.query("UPDATE users SET approved_at = coalesce(approved_at, now()) WHERE id = $1 AND role = 'OFFICER'", [id]);
  if (!rowCount) throw notFound();
}

/** Closes or opens the portal for a bank. Our work on its cases goes on. */
export async function setSuspended(bank: string, suspended: boolean): Promise<void> {
  const { rowCount } = await pool.query("UPDATE banks SET suspended_at = CASE WHEN $2 THEN coalesce(suspended_at, now()) END WHERE id = $1", [bank, suspended]);
  if (!rowCount) throw notFound();
}
