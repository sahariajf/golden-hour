import { answerQuestion, pickSources, writeToCaller } from "../ai/write.ts";
import type { AnswerInput } from "../ai/write.ts";
import { pool } from "../db/pool.ts";
import { recordStep } from "../records/steps.ts";
import { isTrustedIssuer } from "../rules/choose.ts";
import { libraryOfRun } from "../rules/library.ts";
import { cityDay } from "../runs/clock.ts";
import type { RunContext } from "../runs/context.ts";
import type { MessageRow } from "./case-file.ts";

/** Answers a message that needs no case. Returns the answer. */
export async function answerMessage(run: RunContext, message: MessageRow): Promise<string> {
  const about = { runId: run.runId, messageId: message.message_id };
  const { understanding } = message;
  if (understanding.kind === "NO_ACTION") {
    const text = await writeToCaller({ language: understanding.language, message: message.text, facts: ["We read the message. Nothing needs to be done.", "If money is stolen, they can write to us at any time."] }, about);
    await record(run, message, "Answered a message that needs nothing", []);
    return text;
  }

  const today = cityDay(run.clock.now());
  const library = await libraryOfRun(run.runId);
  // An announcement that starts later can still be the answer, such as a branch that moves next week.
  const current = library.documents.filter((document) => !library.withdrawn.has(document.id) && !library.documents.some((other) => other.replaces === document.id && other.effective <= today));
  const trusted = current.filter((document) => isTrustedIssuer(document.issuer));
  const catalogue = trusted.map((document) => `${document.id} | ${document.issuer} | ${document.effective} | ${document.title} | ${document.reading.summary}`).sort().join("\n");
  const notices = (await pool.query<{ id: number; title: string; text: string; updated_at: string }>("SELECT id, title, text, updated_at::text FROM notices WHERE bank = $1 ORDER BY id", [message.bank])).rows;
  const picked = await pickSources({ question: message.text, bank: message.bank, catalogue, notices }, about);

  const mayOpen = picked.documents.filter((id) => trusted.some((document) => document.id === id)).slice(0, 3);
  const documents = (
    await pool.query<AnswerInput["documents"][number]>(
      "SELECT DISTINCT ON (id) id, title, effective::text, body, pdf FROM documents WHERE id = ANY($1) AND (run_id IS NULL OR run_id = $2) ORDER BY id, run_id NULLS LAST",
      [mayOpen, run.runId],
    )
  ).rows;
  const asksAboutOther = understanding.account !== null && !message.customer.accounts.includes(understanding.account);
  const isOthers = asksAboutOther || (understanding.wants_account_details && !understanding.own_account);
  const answer = await answerQuestion(
    {
      language: understanding.language,
      question: message.text,
      bank: message.bank,
      today,
      documents,
      notices: notices.filter((notice) => picked.notices.includes(notice.id)),
      ownAccount: understanding.wants_account_details && !isOthers ? await ownAccounts(run, message) : null,
      note: isOthers ? "They ask about somebody else's account. Say only that you can talk about an account with its owner alone. Don't say whether the person has an account." : null,
    },
    about,
  );
  await record(run, message, answer.answered ? "Answered a question" : "Had no answer to a question", answer.used.filter((id) => mayOpen.includes(id)), isOthers ? "The caller asked about somebody else's account (CN-02)." : undefined);
  return answer.text;
}

/** The login is always true, so these are really the caller's own accounts. */
async function ownAccounts(run: RunContext, message: MessageRow): Promise<unknown> {
  return Promise.all(
    message.customer.accounts.map(async (id) => {
      const account = await run.city.account(id);
      if (account.view === "LIMITED") return { account: id, note: "This bank shows us no balance" };
      const last = (await run.city.accountTransfers(id)).slice(0, 5).map(({ at, dir, amount, memo }) => ({ at, direction: dir, amount, note: memo }));
      return { account: id, type: account.type, balance: account.balance, frozen: account.freezes.filter((freeze) => freeze.status === "ACTIVE").map((freeze) => freeze.amount), last_payments: last };
    }),
  );
}

function record(run: RunContext, message: MessageRow, title: string, documents: string[], reason?: string): Promise<void> {
  return recordStep({ runId: run.runId, messageId: message.message_id, cityTime: run.clock.now().toISOString(), kind: "DECISION", title, reason: reason ?? message.understanding.summary, documents });
}
