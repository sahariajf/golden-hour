import { library } from "../city/client.ts";
import type { CityDocument } from "../city/types.ts";
import { pool, type Db } from "../db/pool.ts";

/** Downloads the documents that we don't have yet. The library never changes, so this is slow only once. */
export async function syncLibrary(): Promise<{ total: number; added: number }> {
  const documents = await library.list();
  const { rows } = await pool.query<{ id: string }>("SELECT id FROM documents WHERE run_id IS NULL");
  const known = new Set(rows.map((row) => row.id));
  const missing = documents.filter((document) => !known.has(document.id));
  for (const document of missing) {
    const pdf = document.attachment ? await library.file(document.attachment.url) : null;
    await saveDocument(pool, document, pdf, null);
  }
  return { total: documents.length, added: missing.length };
}

export async function saveDocument(db: Db, document: CityDocument, pdf: Buffer | null, runId: number | null): Promise<void> {
  await db.query(
    `INSERT INTO documents (id, run_id, issuer, title, issued, effective, replaces, body, pdf)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT DO NOTHING`,
    [
      document.id,
      runId,
      document.issuer,
      document.title,
      document.issued,
      document.effective,
      document.replaces,
      document.body,
      pdf,
    ],
  );
}
