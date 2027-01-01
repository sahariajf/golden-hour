import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { config } from "../config.ts";
import { pool } from "../db/pool.ts";
import { PortalError } from "./errors.ts";
import type { Me } from "./types.ts";

const SESSION_HOURS = 12;
const MOST_TRIES = 10;
const TRIES_WINDOW_MS = 5 * 60_000;
const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt, 32)).toString("hex")}`;
}

async function isRight(password: string, saved: string): Promise<boolean> {
  const [salt = "", hash = ""] = saved.split(":");
  return timingSafeEqual(await derive(password, Buffer.from(salt, "hex"), 32), Buffer.from(hash, "hex"));
}

/** An officer's access depends on their own approval and on their bank. */
const ME = `
  SELECT u.id, u.name, u.email, u.role, u.bank,
         CASE WHEN u.role = 'ADMIN' THEN 'ACTIVE' WHEN u.approved_at IS NULL THEN 'PENDING' WHEN b.suspended_at IS NOT NULL THEN 'SUSPENDED' ELSE 'ACTIVE' END AS access
  FROM users u LEFT JOIN banks b ON b.id = u.bank`;

export async function signUp(input: { name: string; email: string; password: string; bank: string }): Promise<Me> {
  const { rows } = await pool.query<{ id: number }>(
    "INSERT INTO users (name, email, password_hash, role, bank) VALUES ($1, $2, $3, 'OFFICER', $4) ON CONFLICT (email) DO NOTHING RETURNING id",
    [input.name, input.email, await hashPassword(input.password), input.bank],
  );
  if (!rows[0]) throw new PortalError(409, "EMAIL_TAKEN", "There is already an account with this email. Sign in instead.");
  return (await pool.query<Me>(`${ME} WHERE u.id = $1`, [rows[0].id])).rows[0]!;
}

const tries = new Map<string, { count: number; since: number }>();

export async function signIn(email: string, password: string): Promise<Me> {
  stopGuessing(email);
  const { rows } = await pool.query<{ id: number; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = $1", [email]);
  // We always calculate, so the answer takes as long for an unknown email as for a wrong password.
  const right = await isRight(password, rows[0]?.password_hash ?? `${"00".repeat(16)}:${"00".repeat(32)}`);
  if (!rows[0] || !right) throw new PortalError(401, "WRONG_LOGIN", "Email or password is wrong.");
  tries.delete(email);
  return (await pool.query<Me>(`${ME} WHERE u.id = $1`, [rows[0].id])).rows[0]!;
}

function stopGuessing(email: string): void {
  const now = Date.now();
  const known = tries.get(email);
  const current = known && now - known.since < TRIES_WINDOW_MS ? known : { count: 0, since: now };
  current.count++;
  tries.set(email, current);
  if (current.count > MOST_TRIES) throw new PortalError(429, "TOO_MANY_TRIES", "Too many tries. Wait five minutes and try again.");
}

const hashKey = (key: string): string => createHash("sha256").update(key).digest("hex");

export async function startSession(userId: number): Promise<{ key: string; seconds: number }> {
  const key = randomBytes(32).toString("base64url");
  const seconds = SESSION_HOURS * 3600;
  await pool.query("DELETE FROM sessions WHERE expires_at < now()");
  await pool.query("INSERT INTO sessions (key_hash, user_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 second')", [hashKey(key), userId, seconds]);
  return { key, seconds };
}

export async function endSession(key: string | undefined): Promise<void> {
  if (key) await pool.query("DELETE FROM sessions WHERE key_hash = $1", [hashKey(key)]);
}

/** Reads the access anew for each request, so that suspending a bank works at once. */
export async function whoIs(key: string | undefined): Promise<Me | undefined> {
  if (!key) return undefined;
  const { rows } = await pool.query<Me>(`${ME} JOIN sessions s ON s.user_id = u.id WHERE s.key_hash = $1 AND s.expires_at > now()`, [hashKey(key)]);
  return rows[0];
}

/** The first admin comes from the settings. Its password there always counts, so it can be changed. */
export async function createFirstAdmin(): Promise<void> {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = config;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role, approved_at) VALUES ('Golden Hour admin', $1, $2, 'ADMIN', now())
     ON CONFLICT (email) DO UPDATE SET password_hash = excluded.password_hash WHERE users.role = 'ADMIN'`,
    [ADMIN_EMAIL.toLowerCase(), await hashPassword(ADMIN_PASSWORD)],
  );
}
