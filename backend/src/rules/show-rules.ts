/** Prints the rules in force today, so that a person can compare them with the documents: npm run rules */
import { migrate } from "../db/migrate.ts";
import { pool } from "../db/pool.ts";
import { syncLibrary } from "../documents/store.ts";
import { channelAt, rulesInForce } from "./choose.ts";
import { libraryOfRun, prepareRules } from "./library.ts";

await migrate();
console.log("Library:", await syncLibrary(), "Readings:", await prepareRules());
const { documents, withdrawn } = await libraryOfRun(0);
const day = "2027-01-01";
for (const bank of ["BCB", "DOEL", "NEON", "OHB", "SKY"]) {
  for (const action of ["FREEZE", "CONFIRM", "RELEASE"] as const) {
    for (const { rule, documentId } of rulesInForce(documents, bank, action, day, withdrawn)) {
      const evidence = rule.evidence.map((item) => item.kind + (item.above_amount === null ? "" : ` above ${item.above_amount}`)).join(" + ");
      const limits = [rule.freeze_kind, rule.max_per_request && `max ${rule.max_per_request}`, rule.one_request_per_account && "one request", rule.duration_minutes && `${rule.duration_minutes} min`];
      console.log(`${bank} ${action} [${documentId}, cite ${rule.cite}] ${evidence} | ${limits.filter(Boolean).join(", ")}`);
    }
  }
  console.log(`${bank} channel at 23:29 ${channelAt(documents, bank, day, "23:29", withdrawn)}, at 23:30 ${channelAt(documents, bank, day, "23:30", withdrawn)}`);
}
await pool.end();
