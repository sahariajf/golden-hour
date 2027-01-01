import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { config } from "../config.ts";
import { pool } from "../db/pool.ts";
import { AwayError, isAway } from "../worker/away.ts";

/** Reads and writes text. In our test the smaller Haiku misread Banglish, so we don't use it. */
export const READER = "claude-sonnet-5-6" as const;
/** Judges cases and turns bank documents into rules. */
export const JUDGE = "claude-opus-5-6" as const;

type Model = typeof READER | typeof JUDGE;

/** US dollars for one million tokens. */
const PRICES: Record<Model, { input: number; cacheWrite: number; cacheRead: number; output: number }> = {
  [READER]: { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 },
  [JUDGE]: { input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 },
};

const client = new Anthropic({ apiKey: config.ANTHROPIC_API_KEY, maxRetries: 0 });

export interface About {
  runId?: number;
  caseId?: number;
  messageId?: string;
}

interface Question<T> {
  purpose: string;
  model: Model;
  effort?: "low" | "medium" | "high";
  system: string;
  content: Anthropic.ContentBlockParam[];
  schema: z.ZodType<T>;
  about: About;
  timeoutMs?: number;
}

/** Asks for an answer in a fixed shape. If one model fails, the other one tries. */
export async function ask<T>(question: Question<T>): Promise<T> {
  const other = question.model === JUDGE ? READER : JUDGE;
  const errors: string[] = [];
  let isDown = true;
  for (const model of [question.model, other, question.model]) {
    try {
      return await askOnce({ ...question, model });
    } catch (error) {
      errors.push(`${model}: ${error instanceof Error ? error.message : error}`);
      isDown &&= error instanceof Anthropic.APIConnectionError || isAway(error);
    }
  }
  // An AI that is down or too busy can come back, so the work is tried for longer. An answer that it can't give costs money each time.
  const message = `The AI could not answer (${question.purpose}). ${errors.join(" | ")}`;
  throw isDown ? new AwayError(message) : new Error(message);
}

async function askOnce<T>(question: Question<T>): Promise<T> {
  const started = Date.now();
  const answer = await client.messages.parse(
    {
      model: question.model,
      max_tokens: 8000,
      output_config: { effort: question.effort ?? "low", format: zodOutputFormat(question.schema) },
      system: [{ type: "text", text: question.system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: question.content }],
    },
    { timeout: question.timeoutMs ?? 30_000 },
  );
  await saveCost(question, answer.usage, Date.now() - started);
  if (answer.stop_reason !== "end_turn" || answer.parsed_output === null) {
    throw new Error(`no usable answer, stopped because of ${answer.stop_reason}`);
  }
  return answer.parsed_output;
}

async function saveCost(question: Question<unknown>, usage: Anthropic.Usage, durationMs: number): Promise<void> {
  const price = PRICES[question.model];
  const written = usage.cache_creation_input_tokens ?? 0;
  const read = usage.cache_read_input_tokens ?? 0;
  const cost =
    (usage.input_tokens * price.input + written * price.cacheWrite + read * price.cacheRead + usage.output_tokens * price.output) / 1e6;
  const { runId, caseId, messageId } = question.about;
  await pool.query(
    `INSERT INTO llm_calls (run_id, case_id, message_id, purpose, model, input_tokens, cached_tokens, output_tokens, cost_usd, duration_ms)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [runId ?? null, caseId ?? null, messageId ?? null, question.purpose, question.model, usage.input_tokens + written, read, usage.output_tokens, cost, durationMs],
  );
}
