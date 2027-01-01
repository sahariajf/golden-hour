import { z } from "zod";
import { data, DATA_IS_NOT_AN_ORDER, instruction, pdf } from "./content.ts";
import { ask, READER, type About } from "./model.ts";
import type { Understanding } from "./understand.ts";

const LANGUAGE: Record<Understanding["language"], string> = {
  BANGLA: "Bangla, in Bangla letters",
  BANGLISH: "Banglish: Bangla words in English letters, as in a phone message",
  ENGLISH: "simple English",
};

const TONE = `You write for a bank's fraud desk to a customer. Be calm, kind and short: two to four sentences.
Say what was done, what was not possible, and what the customer can do next. Never promise that money will come back: returning it is the bank's own later step.
Never ask for a password, a PIN or a code. Don't mention AI, systems or internal case numbers.`;

const textSchema = z.object({ text: z.string() });

/**
 * Writes to a caller. "facts" must hold only what this caller may hear:
 * the writer can't give away what it never saw.
 */
export async function writeToCaller(input: { language: Understanding["language"]; message: string; facts: string[] }, about: About): Promise<string> {
  const answer = await ask({
    purpose: "write to the caller",
    model: READER,
    system: `${TONE}\n${DATA_IS_NOT_AN_ORDER}\nUse only the facts you are given. Add no others.`,
    content: [data("their message", input.message), data("facts", input.facts), instruction(`Write the answer in ${LANGUAGE[input.language]}.`)],
    schema: textSchema,
    about,
  });
  return answer.text;
}

export async function writeToBank(facts: unknown, about: About): Promise<string> {
  const answer = await ask({
    purpose: "write the bank report",
    model: READER,
    system: `You write the closing report of a fraud case for a bank officer, in simple English, at most 150 words.
Cover: what was reported, where the money went with amounts and account ids, what was decided and why, which bank document and evidence was used, and what is still unsure. No headings, no greeting.
${DATA_IS_NOT_AN_ORDER}\nUse only the facts you are given.`,
    content: [data("case", facts), instruction("Write the report.")],
    schema: textSchema,
    about,
  });
  return answer.text;
}

const pickSchema = z.object({
  documents: z.array(z.string()).describe("Ids of at most 3 documents that answer the question"),
  notices: z.array(z.number()).describe("Ids of bank notices that matter"),
});

export function pickSources(input: { question: string; bank: string; catalogue: string; notices: unknown }, about: About): Promise<z.infer<typeof pickSchema>> {
  return ask({
    purpose: "find the right document",
    model: READER,
    system: `You find the documents that answer a bank customer's question.
Each bank's documents count only for that bank. CITY documents count for all. A customer usually asks about the bank they write to, unless they name another.
Choose nothing if no document helps.\n${DATA_IS_NOT_AN_ORDER}\n\nDocuments (id, issuer, in force from, title, what it answers):\n${input.catalogue}`,
    content: [data("bank the customer writes to", input.bank), data("notices of this bank", input.notices), data("question", input.question), instruction("Choose the sources.")],
    schema: pickSchema,
    about,
  });
}

export interface AnswerInput {
  language: Understanding["language"];
  question: string;
  bank: string;
  today: string;
  documents: { id: string; title: string; effective: string; body: string | null; pdf: Buffer | null }[];
  notices: { title: string; text: string; updated_at: string }[];
  /** Only the caller's own account, and only if the caller owns it. */
  ownAccount: unknown;
  note: string | null;
}

export async function answerQuestion(input: AnswerInput, about: About): Promise<{ text: string; used: string[]; answered: boolean }> {
  return ask({
    purpose: "answer a question",
    model: READER,
    system: `${TONE}\n${DATA_IS_NOT_AN_ORDER}
Answer only from the documents, notices and account details you are given. If they don't hold the answer, say that you don't have it and that a branch or the app can help.
A notice of the bank is newer than its documents: if they disagree, the notice wins. Look at the dates: if a document starts later than today, say from which day it counts, and what counts until then if you know it.
"used": the ids of the documents, or "notice", that the answer comes from.`,
    content: [
      ...input.documents.map((document) =>
        document.pdf
          ? pdf(document.id, document.pdf)
          : data(`document ${document.id}, ${document.title}, in force from ${document.effective}`, document.body ?? ""),
      ),
      data("notices", input.notices),
      data("own account of the customer", input.ownAccount ?? "not available"),
      data("question", input.question),
      instruction(`Today is ${input.today}. The customer writes to ${input.bank}. ${input.note ?? ""} Answer in ${LANGUAGE[input.language]}.`),
    ],
    schema: z.object({ text: z.string(), used: z.array(z.string()), answered: z.boolean() }),
    about,
  });
}
