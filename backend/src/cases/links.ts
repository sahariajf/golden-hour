import { pool } from "../db/pool.ts";

export interface NewLink {
  otherLabel: string;
  reason: string;
}

/**
 * Connects victims whose money went to the same account, also if it has already moved on from there.
 * Accounts that we judged honest connect nobody: many people pay the same shop.
 */
export async function linkVictims(caseId: number): Promise<NewLink[]> {
  const { rows } = await pool.query<{ other_id: number; label: string; accounts: string[] }>(
    `WITH touched AS (
       SELECT c.id, c.run_id, c.city_case_id, a->>'accountId' AS account
       FROM cases c, jsonb_array_elements(c.trace->'accounts') a
       WHERE c.kind = 'THEFT' AND c.judgement->>'theft' = 'YES'
         AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(c.judgement->'accounts') j WHERE j->>'account' = a->>'accountId' AND j->>'role' = 'HONEST')
     )
     SELECT o.id AS other_id, o.city_case_id AS label, array_agg(DISTINCT o.account ORDER BY o.account) AS accounts
     FROM touched m JOIN touched o ON o.run_id = m.run_id AND o.account = m.account AND o.id <> m.id
     WHERE m.id = $1 GROUP BY o.id, o.city_case_id ORDER BY o.id`,
    [caseId],
  );
  const links: NewLink[] = [];
  for (const row of rows) {
    const reason = `Stolen money of both cases went to ${row.accounts.join(" and ")}`;
    const { rowCount } = await pool.query("INSERT INTO case_links (case_id, other_id, reason) VALUES ($1, $2, $3), ($2, $1, $3) ON CONFLICT DO NOTHING", [caseId, row.other_id, reason]);
    if (rowCount) links.push({ otherLabel: row.label, reason });
  }
  return links;
}
