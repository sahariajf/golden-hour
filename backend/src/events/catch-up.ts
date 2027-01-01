import { CityError, CityRun } from "../city/client.ts";
import { config } from "../config.ts";
import { pool } from "../db/pool.ts";
import { saveEvent } from "./store.ts";

/** Reads the events that came while we were stopped. Those we already have are ignored. */
export async function catchUp(log: (message: string) => void): Promise<void> {
  const { rows } = await pool.query<{ id: number; city_run_id: string }>(
    "SELECT id, city_run_id FROM runs WHERE city_url = $1 AND status <> 'ENDED'",
    [config.CITY_URL],
  );
  for (const run of rows) {
    try {
      let added = 0;
      for (const event of await new CityRun(run.city_run_id).inbox(0)) {
        if (await saveEvent(event)) added++;
      }
      log(`Caught up with ${run.city_run_id}: ${added} missed events`);
    } catch (error) {
      if (!(error instanceof CityError && error.code === "RUN_NOT_FOUND")) throw error;
      // The Test Runner that played this run is gone.
      await pool.query("UPDATE runs SET status = 'ENDED' WHERE id = $1", [run.id]);
      log(`${run.city_run_id} no longer exists in the city`);
    }
  }
}
