import { timingSafeEqual } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { z } from "zod";
import type { CityEvent } from "../city/types.ts";
import { config } from "../config.ts";
import { portal } from "../portal/routes.ts";
import { hidePhones } from "../records/private.ts";
import { saveEvent } from "./store.ts";

const eventShape = z.looseObject({
  run_id: z.string().min(1),
  n: z.number().int().nonnegative(),
  kind: z.string().min(1),
  at: z.string().min(1),
});

/** Every log line goes through here, so no phone number can reach the logs. */
const privateLog = { write: (line: string) => void process.stdout.write(hidePhones(line)) };

export function buildServer(): FastifyInstance {
  const server = Fastify({ logger: { level: "info", redact: ["req.headers.authorization", "req.headers.cookie"], stream: privateLog }, disableRequestLogging: true });

  server.get("/health", async () => ({ status: "ok" }));

  server.post("/events", async (request, reply) => {
    if (!isFromCity(request.headers.authorization)) return reply.code(401).send({ error: "WRONG_KEY" });
    const parsed = eventShape.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_EVENT" });
    const event = parsed.data as unknown as CityEvent;
    if (event.kind === "CONNECTION_CHECK") return { received: true };
    const isNew = await saveEvent(event);
    return { received: true, duplicate: !isNew };
  });

  server.register(portal, { prefix: "/api" });

  return server;
}

function isFromCity(header: string | undefined): boolean {
  const expected = Buffer.from(`Bearer ${config.CITY_KEY}`);
  const actual = Buffer.from(header ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
