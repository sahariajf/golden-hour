import { readdir, readFile } from "node:fs/promises";
import { inTransaction } from "./pool.ts";

const folder = new URL("./migrations/", import.meta.url);

/** Applies each new SQL file once, in the order of their names. */
export async function migrate(): Promise<void> {
  await inTransaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(1)");
    await db.query("CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)");
    const done = new Set((await db.query("SELECT name FROM migrations")).rows.map((row) => row.name));
    const files = (await readdir(folder)).filter((name) => name.endsWith(".sql")).sort();
    for (const name of files.filter((file) => !done.has(file))) {
      await db.query(await readFile(new URL(name, folder), "utf8"));
      await db.query("INSERT INTO migrations (name) VALUES ($1)", [name]);
    }
  });
}
