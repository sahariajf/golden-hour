import { CityError, startRun } from "../city/client.ts";
import type { BankId } from "../city/types.ts";
import { config } from "../config.ts";
import { pool } from "../db/pool.ts";
import { hidePhones } from "../records/private.ts";
import { PortalError } from "./errors.ts";

/** The judges' speed, so that a practice run looks like the real one. */
const SECONDS_PER_MINUTE = 9;

/** One thing that happened, with the real time in seconds since the run started. */
interface Moment {
  id: string;
  at: number;
  /** MESSAGE and AI are not steps. All others are the kinds of our steps. */
  kind: string;
  title: string;
  reason: string | null;
  result: string | null;
  documents: string[];
  evidence: string[];
  unsure: string[];
  ai: { model: string; seconds: number; costUsd: number } | null;
  /** The two moments that matter most in a theft. */
  milestone: "ASKED_BANK" | "FROZEN" | null;
}

/** Everything that happened after one message, or after all messages of one case. */
interface Story {
  id: string;
  caseId: number | null;
  label: string | null;
  title: string;
  outcome: string | null;
  bank: BankId;
  customerName: string;
  text: string;
  /** When its last work was done, or null while it goes on. */
  doneAt: number | null;
  moments: Moment[];
}

interface RunRow { id: number; label: string; status: string; secondsPerMinute: number | null; cityStart: Date | null; endsAt: Date | null; started: Date | null }
interface MessageRow { id: string; caseId: number | null; label: string | null; caseTitle: string | null; outcome: string | null; closedAt: Date | null; bank: BankId; name: string; text: string; title: string | null; replied: boolean; received: Date }
interface StepRow { id: number; caseId: number | null; messageId: string | null; kind: string; title: string; reason: string | null; result: string | null; documents: string[]; evidence: string[]; unsure: string[]; at: Date; action: string | null; answer: string | null }
interface CallRow { id: number; caseId: number | null; messageId: string | null; purpose: string; model: string; seconds: number; costUsd: number; at: Date }

/** One run as it really happened, for showing it live or playing it again. Nothing here is made for the show: it is our records. */
export async function liveRun(runId: number | undefined) {
  const { rows } = await pool.query<RunRow>(
    `SELECT r.id, r.city_run_id AS label, r.status, r.seconds_per_minute AS "secondsPerMinute", e.city_time AS "cityStart", r.ends_at AS "endsAt", e.received_at AS started
     FROM runs r LEFT JOIN events e ON e.run_id = r.id AND e.kind = 'RUN_STARTED' WHERE r.id = $1`,
    [runId ?? null],
  );
  const run = rows[0];
  const canStart = config.EVENTS_URL !== undefined;
  if (!run) return { canStart, run: null, now: 0, stories: [] };
  const { started, ...shown } = run;
  const since = (moment: Date): number => (started ? (moment.getTime() - started.getTime()) / 1000 : 0);
  return { canStart, run: shown, now: since(new Date()), stories: started ? await storiesOf(run.id, since) : [] };
}

async function storiesOf(runId: number, since: (moment: Date) => number): Promise<Story[]> {
  const [messages, steps, calls] = await Promise.all([
    pool.query<MessageRow>(
      `SELECT m.message_id AS id, m.case_id AS "caseId", c.city_case_id AS label, c.title AS "caseTitle", c.outcome, c.closed_at AS "closedAt", m.bank, m.customer->>'name' AS name,
              m.text, m.understanding->>'title' AS title, m.reply IS NOT NULL AS replied, e.received_at AS received
       FROM messages m JOIN events e ON e.run_id = m.run_id AND e.kind = 'MESSAGE' AND e.payload->>'id' = m.message_id LEFT JOIN cases c ON c.id = m.case_id
       WHERE m.run_id = $1 ORDER BY e.received_at`,
      [runId],
    ),
    pool.query<StepRow>(
      `SELECT s.id, s.case_id AS "caseId", s.message_id AS "messageId", s.kind, s.title, s.reason, s.result, s.documents, s.evidence, s.unsure, s.created_at AS at,
              a.type AS action, s.data->'result'->>'status' AS answer
       FROM steps s LEFT JOIN actions a ON a.id = (s.data->>'action')::bigint WHERE s.run_id = $1`,
      [runId],
    ),
    pool.query<CallRow>(
      `SELECT id, case_id AS "caseId", message_id AS "messageId", purpose, model, duration_ms / 1000.0::float AS seconds, cost_usd::float AS "costUsd", created_at AS at FROM llm_calls WHERE run_id = $1`,
      [runId],
    ),
  ]);

  const stories = new Map<string, Story>();
  const storyOfMessage = new Map<string, string>();
  for (const message of messages.rows) {
    const id = message.caseId === null ? message.id : `case-${message.caseId}`;
    storyOfMessage.set(message.id, id);
    const text = hidePhones(message.text);
    const story = stories.get(id) ?? {
      id, caseId: message.caseId, label: message.label, title: message.caseTitle ?? message.title ?? "A new message", outcome: message.outcome, bank: message.bank, customerName: message.name, text,
      doneAt: message.closedAt && since(message.closedAt), moments: [],
    };
    stories.set(id, story);
    story.moments.push({ ...EMPTY, id: message.id, at: since(message.received), kind: "MESSAGE", title: `${message.name} wrote to ${message.bank}`, result: text });
  }
  const find = (caseId: number | null, messageId: string | null) => stories.get(caseId === null ? (storyOfMessage.get(messageId ?? "") ?? "") : `case-${caseId}`);

  for (const { caseId, messageId, at, action, answer, ...step } of steps.rows) {
    find(caseId, messageId)?.moments.push({ ...step, id: `step-${step.id}`, at: since(at), ai: null, milestone: milestoneOf(step.kind, action, answer) });
  }
  for (const call of calls.rows) {
    const { model, seconds, costUsd } = call;
    // We save a call when it is over. It belongs where it began.
    find(call.caseId, call.messageId)?.moments.push({ ...EMPTY, id: `ai-${call.id}`, at: since(call.at) - seconds, kind: "AI", title: call.purpose, ai: { model, seconds, costUsd } });
  }
  for (const story of stories.values()) {
    story.moments.sort((a, b) => a.at - b.at);
    const isAnswered = story.caseId === null && messages.rows.some((message) => message.id === story.id && message.replied);
    if (isAnswered) story.doneAt = story.moments.at(-1)!.at;
  }
  return [...stories.values()];
}

const EMPTY = { reason: null, result: null, documents: [], evidence: [], unsure: [], ai: null, milestone: null };

function milestoneOf(kind: string, action: string | null, answer: string | null): Moment["milestone"] {
  if (kind === "ACTION" && (action === "REQUEST_FREEZE" || action === "ESCALATE")) return "ASKED_BANK";
  return kind === "RESULT" && action === "REQUEST_FREEZE" && answer === "ACCEPTED" ? "FROZEN" : null;
}

/** Starts a practice problem, as the Start button of the Test Runner does. On the Evaluator only organizers can. */
export async function startPractice(problem: string): Promise<{ label: string }> {
  if (!config.EVENTS_URL) throw new PortalError(409, "NOT_POSSIBLE", "Practice runs are switched off on this server.");
  try {
    return { label: await startRun(problem, config.EVENTS_URL, SECONDS_PER_MINUTE) };
  } catch (error) {
    if (error instanceof CityError) throw new PortalError(409, error.code, error.message.replace(/^[A-Z_]+: /, ""));
    throw new PortalError(409, "NO_ANSWER", "The Test Runner doesn't answer. Try again in a moment.");
  }
}
