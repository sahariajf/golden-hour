import cookie from "@fastify/cookie";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { BANK_IDS } from "../city/banks.ts";
import { pool } from "../db/pool.ts";
import { endSession, signIn, signUp, startSession, whoIs } from "./accounts.ts";
import { approveOfficer, listBanks, overview, setSuspended } from "./admin.ts";
import { correctCase, listCases, listFreezes, oneCase, pickRun } from "./cases.ts";
import { PortalError } from "./errors.ts";
import { liveRun, startPractice } from "./live.ts";
import { addNotice, changeNotice, listAnswers, listDocuments, listNotices, openDocument, removeNotice } from "./library.ts";
import type { Me } from "./types.ts";

const COOKIE = "golden_hour";

const email = z.email("Enter a valid email address.").max(200).transform((value) => value.toLowerCase());
const signInBody = z.object({ email, password: z.string().min(1, "Enter your password.").max(200) });
const signUpBody = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100),
  email,
  password: z.string().min(8, "Use at least 8 characters for the password.").max(200),
  bank: z.enum(BANK_IDS, "Choose your bank."),
});
const noticeBody = z.object({ title: z.string().trim().min(1, "Give the notice a title.").max(150), text: z.string().trim().min(1, "Write the notice.").max(4000) });
const correctionBody = z.object({
  about: z.enum(["THEFT", "ACCOUNT", "RELEASE"], "Choose the decision that was wrong."),
  account: z.string().max(30).optional(),
  reason: z.string().trim().min(10, "Explain in a sentence why it was wrong, so that we can learn from it.").max(1000),
});
const practiceBody = z.object({ problem: z.string().regex(/^[A-Za-z0-9-]{1,20}$/, "Choose a problem.") });
const runQuery = z.object({ run: z.string().optional() });
const idParam = z.object({ id: z.coerce.number().int().positive() });

function read<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value ?? {});
  if (!result.success) throw new PortalError(400, "INVALID_INPUT", result.error.issues[0]?.message ?? "Something is missing.");
  return result.data;
}

/** The website's API. Every rule about who may see what is checked here, on the server. */
export async function portal(server: FastifyInstance): Promise<void> {
  await server.register(cookie);

  server.setErrorHandler((error, request, reply) => {
    if (error instanceof PortalError) return reply.code(error.status).send({ error: error.code, message: error.message });
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ error: "INVALID_INPUT", message: "We can't read this request." });
    request.log.error(error);
    return reply.code(500).send({ error: "SERVER_ERROR", message: "Something went wrong on our side." });
  });
  server.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: "NOT_FOUND", message: "This page doesn't exist." }));
  server.addHook("onSend", async (_request, reply) => {
    reply.header("cache-control", "no-store");
  });

  server.post("/auth/signup", async (request, reply) => welcome(request, reply, await signUp(read(signUpBody, request.body))));
  server.post("/auth/login", async (request, reply) => {
    const body = read(signInBody, request.body);
    return welcome(request, reply, await signIn(body.email, body.password));
  });
  server.post("/auth/logout", async (request, reply) => {
    await endSession(request.cookies[COOKIE]);
    return reply.clearCookie(COOKIE, { path: "/" }).code(204).send();
  });
  server.get("/auth/me", async (request) => signedIn(request));

  server.get("/runs", async (request) => {
    await active(request);
    const { rows } = await pool.query(`SELECT id, city_run_id AS label, status, coalesce(starts_at, created_at) AS "startedAt" FROM runs ORDER BY id DESC LIMIT 50`);
    return { items: rows };
  });
  server.get("/cases", async (request) => ({ items: await listCases(await active(request), await runOf(request)) }));
  server.get("/cases/:id", async (request) => oneCase(await active(request), read(idParam, request.params).id));
  server.post("/cases/:id/corrections", async (request, reply) => reply.code(201).send(await correctCase(await officer(request), read(idParam, request.params).id, read(correctionBody, request.body))));
  server.get("/freezes", async (request) => ({ items: await listFreezes(await active(request), await runOf(request)) }));
  server.get("/answers", async (request) => ({ items: await listAnswers(await active(request), await runOf(request)) }));

  server.get("/documents", async (request) => ({ items: await listDocuments(await active(request)) }));
  server.get("/documents/:id", async (request) => {
    const { pdf: _pdf, ...document } = await openDocument(await active(request), (request.params as { id: string }).id);
    return document;
  });
  server.get("/documents/:id/pdf", async (request, reply) => {
    const { pdf, id } = await openDocument(await active(request), (request.params as { id: string }).id);
    if (!pdf) throw new PortalError(404, "NOT_FOUND", "This document is not a PDF.");
    return reply.type("application/pdf").header("content-disposition", `inline; filename="${id}.pdf"`).send(pdf);
  });

  server.get("/notices", async (request) => ({ items: await listNotices(await officer(request)) }));
  server.post("/notices", async (request, reply) => reply.code(201).send(await addNotice(await officer(request), read(noticeBody, request.body))));
  server.put("/notices/:id", async (request) => changeNotice(await officer(request), read(idParam, request.params).id, read(noticeBody, request.body)));
  server.delete("/notices/:id", async (request, reply) => {
    await removeNotice(await officer(request), read(idParam, request.params).id);
    return reply.code(204).send();
  });

  server.get("/admin/overview", async (request) => overview(await admin(request), await runOf(request)));
  server.get("/admin/live", async (request) => {
    await admin(request);
    return liveRun(await runOf(request));
  });
  server.post("/admin/practice", async (request, reply) => {
    await admin(request);
    return reply.code(201).send(await startPractice(read(practiceBody, request.body).problem));
  });
  server.get("/admin/banks", async (request) => {
    await admin(request);
    return { items: await listBanks() };
  });
  server.post("/admin/officers/:id/approve", async (request, reply) => {
    await admin(request);
    await approveOfficer(read(idParam, request.params).id);
    return reply.code(204).send();
  });
  for (const [action, suspended] of [["suspend", true], ["restore", false]] as const) {
    server.post(`/admin/banks/:bank/${action}`, async (request, reply) => {
      await admin(request);
      await setSuspended((request.params as { bank: string }).bank, suspended);
      return reply.code(204).send();
    });
  }
}

const runOf = (request: FastifyRequest): Promise<number | undefined> => pickRun(read(runQuery, request.query).run);

async function welcome(request: FastifyRequest, reply: FastifyReply, me: Me): Promise<Me> {
  const { key, seconds } = await startSession(me.id);
  const isHttps = request.headers["x-forwarded-proto"] === "https";
  reply.setCookie(COOKIE, key, { path: "/", httpOnly: true, sameSite: "lax", secure: isHttps, maxAge: seconds });
  return me;
}

async function signedIn(request: FastifyRequest): Promise<Me> {
  const me = await whoIs(request.cookies[COOKIE]);
  if (!me) throw new PortalError(401, "NOT_SIGNED_IN", "Sign in first.");
  return me;
}

async function active(request: FastifyRequest): Promise<Me> {
  const me = await signedIn(request);
  if (me.access === "PENDING") throw new PortalError(403, "PENDING", "We are still checking your request.");
  if (me.access === "SUSPENDED") throw new PortalError(403, "SUSPENDED", "Access for your bank is paused.");
  return me;
}

async function admin(request: FastifyRequest): Promise<Me> {
  const me = await active(request);
  if (me.role !== "ADMIN") throw new PortalError(403, "FORBIDDEN", "Only the Golden Hour team can do this.");
  return me;
}

async function officer(request: FastifyRequest): Promise<Me> {
  const me = await active(request);
  if (me.role !== "OFFICER") throw new PortalError(403, "FORBIDDEN", "Only officers of a bank can do this.");
  return me;
}
