import { setTimeout } from "node:timers/promises";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { runSyntheticMailCycle, syntheticWorker as actor } from "../app/synthetic-mail-cycle.ts";

const pool = new pg.Pool({connectionString:"postgresql://eevora_demo@127.0.0.1:55432/eevora_synthetic"});
const db = drizzle(pool);
const stop = new AbortController();
const once = process.argv.includes("--once");
for (const signal of ["SIGINT","SIGTERM"]) process.once(signal, () => stop.abort());
try {
  while (!stop.signal.aborted) {
    const {rows: firms} = await db.transaction(async tx => {
      await tx.execute(sql`select set_config('eevora.user_id',${actor},true),set_config('eevora.firm_id','',true)`);
      return tx.execute(sql`select firm_id from memberships where user_id=${actor} and active order by firm_id`);
    });
    for (const {firm_id: firm} of firms) {
      try {
        await db.transaction(async tx => {
          await tx.execute(sql`select set_config('eevora.firm_id',${firm},true),set_config('eevora.user_id',${actor},true)`);
          await runSyntheticMailCycle(tx,firm,actor);
        });
      } catch {
        if (once) throw new Error("Synthetic mail cycle failed.");
        console.error("Synthetic mail cycle failed; retrying next cycle.");
      }
    }
    if (once) break;
    await setTimeout(5000,undefined,{signal:stop.signal}).catch(error => {
      if (error.name !== "AbortError") throw error;
    });
  }
} finally { await pool.end(); }
