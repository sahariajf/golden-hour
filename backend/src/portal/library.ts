import { pool } from "../db/pool.ts";
import { isInForce } from "../rules/choose.ts";
import { libraryOfRun } from "../rules/library.ts";
import { cityDay } from "../runs/clock.ts";
import { isNamedInACase, pickRun } from "./cases.ts";
import { notFound } from "./errors.ts";
import type { Me } from "./types.ts";

interface DocumentView {
  id: string;
  issuer: string;
  title: string;
  effective: string;
  inForce: boolean;
  hasPdf: boolean;
  body: string | null;
}

/** An officer reads the documents of their own bank and of the city. */
const isOwn = (me: Me, issuer: string): boolean => me.role === "ADMIN" || issuer === me.bank || issuer === "CITY";

export async function listDocuments(me: Me): Promise<DocumentView[]> {
  const runId = (await pickRun(undefined)) ?? 0;
  const { documents, withdrawn } = await libraryOfRun(runId);
  const { rows } = await pool.query<{ id: string }>("SELECT id FROM documents WHERE pdf IS NOT NULL AND (run_id IS NULL OR run_id = $1)", [runId]);
  const pdfs = new Set(rows.map((row) => row.id));
  const today = cityDay(new Date());
  return documents
    .filter((document) => isOwn(me, document.issuer))
    .map((document) => ({
      id: document.id,
      issuer: document.issuer,
      title: document.title,
      effective: document.effective,
      inForce: isInForce(document, documents, today, withdrawn),
      hasPdf: pdfs.has(document.id),
      body: null,
    }))
    .sort((a, b) => Number(b.inForce) - Number(a.inForce) || a.id.localeCompare(b.id));
}

/** Another bank's document is open to an officer only if one of their own cases names it. */
export async function openDocument(me: Me, id: string): Promise<DocumentView & { pdf: Buffer | null }> {
  const runId = (await pickRun(undefined)) ?? 0;
  const { rows } = await pool.query<{ id: string; issuer: string; title: string; effective: string; body: string | null; pdf: Buffer | null }>(
    "SELECT id, issuer, title, effective::text, body, pdf FROM documents WHERE id = $1 ORDER BY (run_id = $2) DESC NULLS LAST, run_id DESC NULLS LAST LIMIT 1",
    [id, runId],
  );
  const row = rows[0];
  if (!row || !(isOwn(me, row.issuer) || (await isNamedInACase(me, id)))) throw notFound();
  const { documents, withdrawn } = await libraryOfRun(runId);
  const read = documents.find((document) => document.id === id);
  return { ...row, inForce: read ? isInForce(read, documents, cityDay(new Date()), withdrawn) : false, hasPdf: row.pdf !== null };
}

const NOTICE = `id, title, text, updated_at AS "updatedAt"`;

export async function listNotices(me: Me) {
  return (await pool.query(`SELECT ${NOTICE} FROM notices WHERE bank = $1 ORDER BY updated_at DESC`, [me.bank])).rows;
}

export async function addNotice(me: Me, notice: { title: string; text: string }) {
  return (await pool.query(`INSERT INTO notices (bank, title, text) VALUES ($1, $2, $3) RETURNING ${NOTICE}`, [me.bank, notice.title, notice.text])).rows[0];
}

/** The bank is part of each query, so nobody can touch a notice of another bank. */
export async function changeNotice(me: Me, id: number, notice: { title: string; text: string }) {
  const { rows } = await pool.query(`UPDATE notices SET title = $3, text = $4, updated_at = now() WHERE id = $1 AND bank = $2 RETURNING ${NOTICE}`, [id, me.bank, notice.title, notice.text]);
  if (!rows[0]) throw notFound();
  return rows[0];
}

export async function removeNotice(me: Me, id: number): Promise<void> {
  const { rowCount } = await pool.query("DELETE FROM notices WHERE id = $1 AND bank = $2", [id, me.bank]);
  if (!rowCount) throw notFound();
}

/** Questions and thanks that we answered without opening a case. */
export async function listAnswers(me: Me, runId: number | undefined) {
  const { rows } = await pool.query(
    `SELECT m.message_id AS id, m.city_time AS at, m.bank, m.customer->>'name' AS "customerName", m.text, m.reply, m.understanding->>'kind' AS kind,
            coalesce((SELECT array_agg(DISTINCT d) FROM steps s, unnest(s.documents) d WHERE s.run_id = m.run_id AND s.message_id = m.message_id), '{}') AS documents,
            coalesce((SELECT sum(cost_usd) FROM llm_calls l WHERE l.run_id = m.run_id AND l.message_id = m.message_id), 0)::float AS "llmCostUsd"
     FROM messages m WHERE m.run_id = $1 AND m.case_id IS NULL AND m.reply IS NOT NULL AND ($2::text IS NULL OR m.bank = $2) ORDER BY m.city_time DESC`,
    [runId ?? null, me.role === "ADMIN" ? null : me.bank],
  );
  return rows;
}
