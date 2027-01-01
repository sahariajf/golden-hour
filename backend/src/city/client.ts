import { config } from "../config.ts";
import { RateLimiter } from "./limiter.ts";
import type { Account, AccountTransfer, CityAction, CityDocument, CityEvent, Freeze, RunStatus, Transfer } from "./types.ts";

// The city allows 10 requests a second for each run.
const REQUESTS_PER_SECOND = 9;
const TIMEOUT_MS = 15_000;
const SLOW_DOWN_RETRIES = 4;

export class CityError extends Error {
  readonly status: number;
  readonly code: string;
  /** The case that already has the message, if the error is about that. */
  readonly caseId: string | undefined;

  constructor(status: number, code: string, message: string, caseId?: string) {
    super(`${code}: ${message}`);
    this.status = status;
    this.code = code;
    this.caseId = caseId;
  }
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  headers?: Record<string, string>;
}

const limiters = new Map<string, RateLimiter>();

async function send(scope: string, path: string, options: RequestOptions = {}): Promise<Response> {
  const limiter = limiters.get(scope) ?? new RateLimiter(REQUESTS_PER_SECOND);
  limiters.set(scope, limiter);
  for (let attempt = 0; ; attempt++) {
    await limiter.wait();
    const response = await fetch(config.CITY_URL + path, {
      method: options.method ?? "GET",
      headers: {
        authorization: `Bearer ${config.CITY_KEY}`,
        ...(options.body === undefined ? {} : { "content-type": "application/json" }),
        ...options.headers,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return response;
    const error = await readError(response);
    if (error.code !== "SLOW_DOWN" || attempt >= SLOW_DOWN_RETRIES) throw error;
    await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
  }
}

async function readError(response: Response): Promise<CityError> {
  const text = await response.text();
  try {
    const body = JSON.parse(text) as { error: string; message: string; case_id?: string };
    return new CityError(response.status, body.error, body.message, body.case_id);
  } catch {
    return new CityError(response.status, "UNREADABLE_ERROR", text.slice(0, 200));
  }
}

/** The bank documents, which need no run. */
export const library = {
  async list(): Promise<CityDocument[]> {
    const documents: CityDocument[] = [];
    let path: string | null = "/v1/documents?limit=50";
    while (path) {
      const page = (await (await send("library", path)).json()) as { documents: CityDocument[]; next: string | null };
      documents.push(...page.documents);
      path = page.next;
    }
    return documents;
  },

  async file(url: string): Promise<Buffer> {
    return Buffer.from(await (await send("library", url)).arrayBuffer());
  },
};

/** Starts a problem. The Evaluator allows this only to organizers. Returns the run's id in the city. */
export async function startRun(problem: string, eventsUrl: string, secondsPerMinute: number): Promise<string> {
  const body = { problem, team_url: eventsUrl, seconds_per_minute: secondsPerMinute };
  return ((await (await send("library", "/v1/runs", { method: "POST", body })).json()) as { run_id: string }).run_id;
}

/** The city's API for one run. */
export class CityRun {
  #run: string;

  constructor(cityRunId: string) {
    this.#run = cityRunId;
  }

  async connectBank(bank: string, token: string): Promise<void> {
    await this.#call(`/banks/${bank}/connect`, { method: "POST", body: { token } });
  }

  status(): Promise<RunStatus> {
    return this.#json("");
  }

  action(id: string): Promise<CityAction> {
    return this.#json(`/actions/${id}`);
  }

  freeze(id: string): Promise<Freeze> {
    return this.#json(`/freezes/${id}`);
  }

  async inbox(after: number): Promise<CityEvent[]> {
    return (await this.#json<{ events: CityEvent[] }>(`/inbox?after=${after}`)).events;
  }

  account(id: string): Promise<Account> {
    return this.#json(`/accounts/${encodeURIComponent(id)}`);
  }

  transfer(ref: string): Promise<Transfer> {
    return this.#json(`/transfers/${encodeURIComponent(ref)}`);
  }

  async accountTransfers(id: string, from?: string): Promise<AccountTransfer[]> {
    const query = from ? `?from=${encodeURIComponent(from)}` : "";
    return (await this.#json<{ transfers: AccountTransfer[] }>(`/accounts/${encodeURIComponent(id)}/transfers${query}`)).transfers;
  }

  async file(url: string): Promise<Buffer> {
    return Buffer.from(await (await send(this.#run, url)).arrayBuffer());
  }

  async reply(messageId: string, message: string): Promise<void> {
    await this.#call(`/messages/${messageId}/reply`, { method: "POST", body: { message } });
  }

  async openCase(messageIds: string[]): Promise<string> {
    return (await this.#json<{ case_id: string }>("/cases", { method: "POST", body: { message_ids: messageIds } })).case_id;
  }

  async addMessage(caseId: string, messageId: string): Promise<void> {
    await this.#call(`/cases/${caseId}/messages`, { method: "POST", body: { message_id: messageId } });
  }

  startAction(caseId: string, request: unknown, idempotencyKey: string): Promise<{ action_id: string; ready_at: string }> {
    return this.#json(`/cases/${caseId}/actions`, {
      method: "POST",
      body: request,
      headers: { "idempotency-key": idempotencyKey },
    });
  }

  async closeCase(caseId: string, body: unknown): Promise<void> {
    await this.#call(`/cases/${caseId}/close`, { method: "POST", body });
  }

  #call(path: string, options?: RequestOptions): Promise<Response> {
    return send(this.#run, `/v1/runs/${this.#run}${path}`, options);
  }

  async #json<T>(path: string, options?: RequestOptions): Promise<T> {
    return (await (await this.#call(path, options)).json()) as T;
  }
}
