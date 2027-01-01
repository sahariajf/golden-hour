import { hidePhones } from "../records/private.ts";
import { failJob, finishJob, retryJob, takeJob, type Job } from "./queue.ts";

export type JobHandler = (job: Job) => Promise<void>;

const MAX_AT_ONCE = 16;
const MAX_ATTEMPTS = 6;
const IDLE_MS = 100;

export class Worker {
  #handlers: Record<string, JobHandler>;
  #log: (message: string) => void;
  #running = new Set<Promise<void>>();
  #stopped = false;
  #loop: Promise<void> | undefined;

  constructor(handlers: Record<string, JobHandler>, log: (message: string) => void) {
    this.#handlers = handlers;
    this.#log = log;
  }

  start(): void {
    this.#loop = this.#run();
  }

  /** Takes no new jobs and waits for those that are running. */
  async stop(): Promise<void> {
    this.#stopped = true;
    await this.#loop;
    await Promise.allSettled(this.#running);
  }

  async #run(): Promise<void> {
    while (!this.#stopped) {
      const job = this.#running.size < MAX_AT_ONCE ? await this.#take() : undefined;
      if (!job) {
        await new Promise((resolve) => setTimeout(resolve, IDLE_MS));
        continue;
      }
      const work = this.#handle(job).finally(() => this.#running.delete(work));
      this.#running.add(work);
    }
  }

  async #take(): Promise<Job | undefined> {
    try {
      return await takeJob();
    } catch (error) {
      this.#log(`Could not read the job queue: ${describe(error)}`);
      return undefined;
    }
  }

  async #handle(job: Job): Promise<void> {
    try {
      const handler = this.#handlers[job.kind];
      if (!handler) throw new Error(`No handler for job kind ${job.kind}`);
      await handler(job);
      await finishJob(job.id);
    } catch (error) {
      await this.#giveBack(job, describe(error));
    }
  }

  async #giveBack(job: Job, error: string): Promise<void> {
    this.#log(`Job ${job.id} (${job.kind}) failed, attempt ${job.attempts}: ${error}`);
    try {
      if (job.attempts >= MAX_ATTEMPTS) await failJob(job.id, error);
      else await retryJob(job.id, error, 250 * 2 ** job.attempts);
    } catch (dbError) {
      // The job stays RUNNING and is taken back at the next start.
      this.#log(`Could not save the failure of job ${job.id}: ${describe(dbError)}`);
    }
  }
}

function describe(error: unknown): string {
  return hidePhones(error instanceof Error ? error.message : String(error));
}
