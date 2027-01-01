import { understand, type Understanding, type UnderstandInput } from "../ai/understand.ts";
import { CityError } from "../city/client.ts";
import type { Account, CityFile, Customer, Transfer } from "../city/types.ts";
import { pool } from "../db/pool.ts";
import type { RunContext } from "../runs/context.ts";

const RECENT_MS = 36 * 60 * 60_000;
const MOST_PAYMENTS = 15;
const MOST_NAMED_TRANSFERS = 5;

interface MessageToRead {
  message_id: string;
  bank: string;
  customer: Customer;
  text: string;
  transfer_ref: string | null;
  attachments: CityFile[];
}

/** Collects the records around a message, lets the AI read it, and keeps only transfers that really exist. */
export async function readMessage(run: RunContext, message: MessageToRead, answers: UnderstandInput["answers"] = [], caseId?: number): Promise<Understanding> {
  const since = new Date(run.clock.now().getTime() - RECENT_MS).toISOString();
  const [namedTransfers, accounts, recentPayments, openCases, files] = await Promise.all([
    Promise.all(namedIn(message).map((ref) => findTransfer(run, ref))).then((found) => found.filter((transfer) => transfer !== null)),
    Promise.all(message.customer.accounts.map((id) => run.city.account(id))),
    Promise.all(
      message.customer.accounts.map(async (account) => ({
        account,
        payments: (await run.city.accountTransfers(account, since)).filter((transfer) => transfer.dir === "OUT").slice(0, MOST_PAYMENTS),
      })),
    ),
    listOpenCases(run.runId),
    Promise.all(message.attachments.map(async (file) => ({ id: file.id, name: file.name, content: await run.city.file(file.url) }))),
  ]);
  const understanding = await understand(
    { text: message.text, bank: message.bank, customer: message.customer, namedTransfers, recentPayments, frozenOnOwnAccounts: frozen(accounts), openCases, answers, files },
    { runId: run.runId, messageId: message.message_id, caseId },
  );
  return { ...understanding, transfer_refs: await existing(run, understanding, message.transfer_ref) };
}

/** The transfer that came with the message, and ids in its text. A relative who reports a theft often only writes the id. */
function namedIn({ transfer_ref, text }: MessageToRead): string[] {
  const written = text.toUpperCase().match(/TX-\d+/g) ?? [];
  return [...new Set([...(transfer_ref ? [transfer_ref] : []), ...written])].slice(0, MOST_NAMED_TRANSFERS);
}

export async function findTransfer(run: RunContext, ref: string): Promise<Transfer | null> {
  try {
    return await run.city.transfer(ref);
  } catch (error) {
    if (error instanceof CityError && error.code === "TRANSFER_NOT_FOUND") return null;
    throw error;
  }
}

async function existing(run: RunContext, understanding: Understanding, sentWithIt: string | null): Promise<string[]> {
  const claimed = new Set(understanding.transfer_refs);
  if (understanding.kind === "THEFT" && sentWithIt) claimed.add(sentWithIt);
  const found = await Promise.all([...claimed].map((ref) => findTransfer(run, ref)));
  return found.filter((transfer) => transfer !== null).map((transfer) => transfer.ref);
}

function frozen(accounts: Account[]): UnderstandInput["frozenOnOwnAccounts"] {
  return accounts.flatMap((account) =>
    account.view === "FULL" ? account.freezes.filter((freeze) => freeze.status !== "RELEASED" && freeze.status !== "LAPSED").map((freeze) => ({ account: account.account_id, amount: freeze.amount })) : [],
  );
}

async function listOpenCases(runId: number): Promise<UnderstandInput["openCases"]> {
  const { rows } = await pool.query(
    `SELECT c.city_case_id AS label, c.title, c.theft_refs AS transfers, coalesce(array_agg(DISTINCT a) FILTER (WHERE a IS NOT NULL), '{}') AS accounts,
            array_agg(DISTINCT m.customer->>'name') AS victims, min(c.summary) AS summary
     FROM cases c LEFT JOIN messages m ON m.case_id = c.id LEFT JOIN LATERAL jsonb_array_elements_text(m.customer->'accounts') a ON true
     WHERE c.run_id = $1 AND c.kind = 'THEFT' AND c.closed_at IS NULL GROUP BY c.id ORDER BY c.id`,
    [runId],
  );
  return rows;
}
