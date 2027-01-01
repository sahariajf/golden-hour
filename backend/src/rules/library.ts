import { readDocument } from "../ai/read-document.ts";
import { pool } from "../db/pool.ts";
import type { DocumentReading, ReadDocument } from "./types.ts";

interface DocumentRow {
  id: string;
  issuer: string;
  title: string;
  effective: string;
  replaces: string | null;
  body: string | null;
  pdf: Buffer | null;
  content_hash: string;
}

const COLUMNS = "d.id, d.issuer, d.title, d.effective::text, d.replaces, d.body, d.pdf, d.content_hash";
const READ_AT_ONCE = 16;

let shared: ReadDocument[] = [];

/** Lets the AI read each new or changed document once. Later starts take the saved readings. */
export async function prepareRules(): Promise<{ read: number; total: number }> {
  const { rows } = await pool.query<DocumentRow>(
    `SELECT ${COLUMNS} FROM documents d
     LEFT JOIN document_readings r ON r.document_id = d.id AND r.run_id IS NULL
     WHERE d.run_id IS NULL AND r.content_hash IS DISTINCT FROM d.content_hash`,
  );
  const waiting = [...rows];
  await Promise.all(
    Array.from({ length: READ_AT_ONCE }, async () => {
      for (let document = waiting.pop(); document; document = waiting.pop()) {
        await saveReading(document, null, await readDocument(document));
      }
    }),
  );
  await loadSavedRules();
  return { read: rows.length, total: shared.length };
}

/** Takes what the AI read earlier, so that we can work at once after a restart. */
export async function loadSavedRules(): Promise<void> {
  shared = await loadReadings("d.run_id IS NULL", []);
}

/** Reads a document that a bank changed during a run. It counts for that run only. */
export async function readChangedDocument(documentId: string, runId: number): Promise<DocumentReading> {
  const { rows } = await pool.query<DocumentRow>(`SELECT ${COLUMNS} FROM documents d WHERE d.id = $1 AND d.run_id = $2`, [documentId, runId]);
  const document = rows[0];
  if (!document) throw new Error(`Document ${documentId} is missing in run ${runId}`);
  const reading = await readDocument(document, { runId });
  await saveReading(document, runId, reading);
  return reading;
}

export interface RunLibrary {
  documents: ReadDocument[];
  withdrawn: Set<string>;
}

/** All documents as they stand in one run. */
export async function libraryOfRun(runId: number): Promise<RunLibrary> {
  if (shared.length === 0) throw new Error("The bank documents are not ready yet");
  const changed = await loadReadings("d.run_id = $1", [runId]);
  const { rows } = await pool.query<{ document_id: string }>("SELECT document_id FROM withdrawn_documents WHERE run_id = $1", [runId]);
  const changedIds = new Set(changed.map((document) => document.id));
  const withdrawn = new Set(rows.map((row) => row.document_id).filter((id) => !changedIds.has(id)));
  return { documents: [...shared.filter((document) => !changedIds.has(document.id)), ...changed], withdrawn };
}

async function saveReading(document: DocumentRow, runId: number | null, reading: DocumentReading): Promise<void> {
  await pool.query(
    `INSERT INTO document_readings (document_id, run_id, content_hash, reading) VALUES ($1, $2, $3, $4)
     ON CONFLICT (run_id, document_id) DO UPDATE SET content_hash = excluded.content_hash, reading = excluded.reading, created_at = now()`,
    [document.id, runId, document.content_hash, reading],
  );
}

async function loadReadings(where: string, values: unknown[]): Promise<ReadDocument[]> {
  const { rows } = await pool.query<ReadDocument>(
    `SELECT d.id, d.issuer, d.title, d.effective::text, d.replaces, r.reading
     FROM documents d JOIN document_readings r ON r.document_id = d.id AND r.run_id IS NOT DISTINCT FROM d.run_id
     WHERE ${where}`,
    values,
  );
  return rows;
}
