import type { ReleaseJudgement, TheftJudgement } from "../ai/judge.ts";
import { advanceSoon } from "../cases/wake.ts";
import { bankOfAccount } from "../city/banks.ts";
import { pool } from "../db/pool.ts";
import { recordStep } from "../records/steps.ts";
import { PortalError } from "./errors.ts";
import { homeBanks, type CaseParts } from "./privacy.ts";
import type { CorrectionView, Me, UsedCorrectionView } from "./types.ts";

export interface NewCorrection {
  about: "THEFT" | "ACCOUNT" | "RELEASE";
  account?: string;
  reason: string;
}

interface CorrectedCase {
  id: number;
  run_id: number;
  title: string;
  summary: string | null;
  closed_at: Date | null;
  judgement: TheftJudgement | ReleaseJudgement | null;
  account_id: string | null;
  parts: CaseParts;
}

/** Saves that a decision was wrong. An open case is looked at again at once, and later cases learn from it. */
export async function addCorrection(me: Me, item: CorrectedCase, input: NewCorrection): Promise<void> {
  const weDecided = describeDecision(me, item, input);
  const { rows } = await pool.query<{ id: number }>(
    "INSERT INTO corrections (case_id, user_id, bank, about, account_id, situation, we_decided, reason) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id",
    [item.id, me.id, me.bank, input.about, input.account ?? null, [item.title, item.summary].filter(Boolean).join(". "), weDecided, input.reason],
  );
  await recordStep({ runId: item.run_id, caseId: item.id, kind: "EVENT", title: `An officer of ${me.bank} marked a decision as wrong`, reason: weDecided, result: input.reason, data: { correction: rows[0]!.id, bank: me.bank } });
  if (!item.closed_at) await advanceSoon(item.run_id, item.id);
}

/** An officer can correct only what they may see: decisions about their own bank's customers and accounts. */
function describeDecision(me: Me, { judgement, parts, account_id }: CorrectedCase, { about, account }: NewCorrection): string {
  const noSuch = new PortalError(400, "INVALID_INPUT", "There is no such decision in this case.");
  if (!judgement) throw noSuch;
  if (about === "RELEASE") {
    if (!("decision" in judgement) || (account_id && bankOfAccount(account_id) !== me.bank)) throw noSuch;
    return `${judgement.decision === "RELEASE" ? "Lift the freeze" : "Keep the freeze"}: ${judgement.reason}`;
  }
  if (!("theft" in judgement)) throw noSuch;
  if (about === "THEFT") {
    if (!homeBanks(parts).has(me.bank!)) throw noSuch;
    return `Theft: ${judgement.theft.toLowerCase()}. ${judgement.theft_reason}`;
  }
  const verdict = judgement.accounts.find((item) => item.account === account);
  if (!verdict || bankOfAccount(verdict.account) !== me.bank) throw noSuch;
  return `The account is ${verdict.role.toLowerCase()} (${verdict.confidence.toLowerCase()}): ${verdict.reason}`;
}

export async function correctionsOf(me: Me, caseId: number): Promise<{ corrections: CorrectionView[]; usedCorrections: UsedCorrectionView[] }> {
  const own = me.role === "ADMIN" ? null : me.bank;
  const [made, used] = await Promise.all([
    pool.query<CorrectionView>(
      `SELECT c.id, c.about, c.account_id AS account, c.we_decided AS "weDecided", c.reason, u.name AS "by", c.bank, c.created_at AS at
       FROM corrections c JOIN users u ON u.id = c.user_id WHERE c.case_id = $1 AND ($2::text IS NULL OR c.bank = $2) ORDER BY c.id`,
      [caseId, own],
    ),
    pool.query<UsedCorrectionView>(
      `SELECT c.id, c.bank, c.reason, x.how, c.case_id AS "fromCaseId", k.city_case_id AS "fromCaseLabel", r.city_run_id AS "fromRunLabel"
       FROM correction_uses x JOIN corrections c ON c.id = x.correction_id JOIN cases k ON k.id = c.case_id JOIN runs r ON r.id = k.run_id
       WHERE x.case_id = $1 AND ($2::text IS NULL OR c.bank = $2) ORDER BY c.id`,
      [caseId, own],
    ),
  ]);
  return { corrections: made.rows, usedCorrections: used.rows };
}
