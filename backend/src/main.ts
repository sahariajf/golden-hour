import { checkInterruptedActions } from "./actions/send.ts";
import { wakeForgottenCases } from "./cases/wake.ts";
import { config } from "./config.ts";
import { migrate } from "./db/migrate.ts";
import { pool } from "./db/pool.ts";
import { syncLibrary } from "./documents/store.ts";
import { catchUp } from "./events/catch-up.ts";
import { buildServer } from "./events/server.ts";
import { createFirstAdmin } from "./portal/accounts.ts";
import { loadSavedRules, prepareRules } from "./rules/library.ts";
import { handlers } from "./worker/handlers.ts";
import { takeBackCutOffJobs } from "./worker/queue.ts";
import { Worker } from "./worker/worker.ts";

const WAKE_EVERY_MS = 30_000;

const server = buildServer();
const log = (message: string) => server.log.info(message);

for (const kind of ["uncaughtException", "unhandledRejection"] as const) {
  process.on(kind, (error: unknown) => {
    server.log.fatal(`${kind}: ${error instanceof Error ? error.stack : error}`);
    process.exit(1);
  });
}

await migrate();
log(`Took back ${await takeBackCutOffJobs()} unfinished jobs`);
await checkInterruptedActions();
await loadSavedRules();
await createFirstAdmin();
await server.listen({ port: config.PORT, host: "0.0.0.0" });

const worker = new Worker(handlers, log);
worker.start();

// Work that failed for good must not leave its case open until the end of the run.
const waking = setInterval(() => {
  wakeForgottenCases().then(
    (cases) => cases && log(`Looking again at ${cases} cases that nothing was waiting for`),
    (error: unknown) => server.log.error(`Could not look for forgotten cases: ${error instanceof Error ? error.message : error}`),
  );
}, WAKE_EVERY_MS);

// The city may be unreachable for a moment. That must not stop the backend.
inBackground("Catching up", () => catchUp(log));
inBackground("Loading the bank documents", async () => {
  const { total, changed } = await syncLibrary();
  const { read } = await prepareRules();
  log(`Bank documents: ${total}, ${changed} new or changed, ${read} read by the AI`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    clearInterval(waking);
    await server.close();
    await worker.stop();
    await pool.end();
    process.exit(0);
  });
}

function inBackground(name: string, work: () => Promise<void>, attempt = 1): void {
  work().catch((error: unknown) => {
    server.log.error(`${name} failed, trying again: ${error instanceof Error ? error.message : error}`);
    setTimeout(() => inBackground(name, work, attempt + 1), Math.min(1000 * 2 ** attempt, 30_000));
  });
}
