import { pool } from "../db/pool.ts";

/** What an officer said about an earlier decision, as the AI gets to read it. */
export interface PastCorrection {
  id: number;
  about: "THEFT" | "ACCOUNT" | "RELEASE";
  situation: string;
  we_decided: string;
  officer_says: string;
  bank: string;
  is_this_case: boolean;
}

export interface CorrectionUse {
  id: number;
  how: string;
}

const MOST_CORRECTIONS = 20;

/**
 * The newest corrections by officers of the banks in this case.
 * A bank teaches us only about cases that concern it, so no bank can change how we treat another one.
 */
export async function correctionsFor(caseId: number, banks: string[], about: PastCorrection["about"][]): Promise<PastCorrection[]> {
  const { rows } = await pool.query<PastCorrection>(
    `SELECT id, about, situation, we_decided, reason AS officer_says, bank, case_id = $1 AS is_this_case FROM corrections
     WHERE bank = ANY($2) AND about = ANY($3) ORDER BY id DESC LIMIT ${MOST_CORRECTIONS}`,
    [caseId, banks, about],
  );
  return rows;
}

/** Remembers which corrections helped, so that the portal can show them. Returns the new ones. */
export async function saveUses(caseId: number, given: PastCorrection[], uses: CorrectionUse[]): Promise<(CorrectionUse & { correction: PastCorrection })[]> {
  const fresh: (CorrectionUse & { correction: PastCorrection })[] = [];
  for (const use of uses) {
    // The AI may name only corrections that it was given.
    const correction = given.find((item) => item.id === use.id);
    if (!correction) continue;
    const { rowCount } = await pool.query("INSERT INTO correction_uses (correction_id, case_id, how) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [use.id, caseId, use.how]);
    if (rowCount) fresh.push({ ...use, correction });
  }
  return fresh;
}
