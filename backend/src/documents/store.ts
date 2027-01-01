import { createHash } from "node:crypto";
import { library } from "../city/client.ts";
import type { CityDocument } from "../city/types.ts";
import { pool, type Db } from "../db/pool.ts";

/** Downloads the documents, and replaces those whose content changed. */
export async function syncLibrary(): Promise<{ total: number; changed: number }> {
  const documents = await library.list();
  const { rows } = await pool.query<{ id: string; content_hash: string | null }>("SELECT id, content_hash FROM documents WHERE run_id IS NULL");
  const known = new Map(rows.map((row) => [row.id, row.content_hash]));
  let changed = 0;
  for (const document of documents) {
    const pdf = document.attachment ? await library.file(document.attachment.url) : null;
    if (known.get(document.id) === hashOf(document, pdf)) continue;
    await saveDocument(pool, document, pdf, null);
    changed++;
  }
  return { total: documents.length, changed };
}

export async function saveDocument(db: Db, document: CityDocument, pdf: Buffer | null, runId: number | null): Promise<void> {
  await db.query(
    `INSERT INTO documents (id, run_id, issuer, title, issued, effective, replaces, body, pdf, content_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (run_id, id) DO UPDATE SET issuer = excluded.issuer, title = excluded.title, issued = excluded.issued,
       effective = excluded.effective, replaces = excluded.replaces, body = excluded.body, pdf = excluded.pdf, content_hash = excluded.content_hash`,
    [document.id, runId, document.issuer, document.title, document.issued, document.effective, document.replaces, document.body, pdf, hashOf(document, pdf)],
  );
}

function hashOf(document: CityDocument, pdf: Buffer | null): string {
  const { issuer, title, effective, replaces, body } = document;
  return createHash("sha256")
    .update(JSON.stringify([issuer, title, effective, replaces, body]))
    .update(pdf ?? "")
    .digest("hex");
}
