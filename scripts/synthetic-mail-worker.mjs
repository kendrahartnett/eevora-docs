import { setTimeout } from "node:timers/promises";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { runMailCommand } from "../app/synthetic-mail.ts";
import { runDueCampaigns } from "../app/campaigns.ts";

const pool = new pg.Pool({connectionString:"postgresql://eevora_demo@127.0.0.1:55432/eevora_synthetic"});
const db = drizzle(pool);
const actor = "synthetic-mail-worker";
const stop = new AbortController();
const once = process.argv.includes("--once");
for (const signal of ["SIGINT","SIGTERM"]) process.once(signal, () => stop.abort());
try {
  while (!stop.signal.aborted) {
    for (const firm of ["demo-northline","demo-cedar"]) {
      try {
        await db.transaction(async tx => {
          await tx.execute(sql`select set_config('eevora.firm_id',${firm},true),set_config('eevora.user_id',${actor},true)`);
          await runMailCommand(tx,firm,actor,"plan","");
          await runMailCommand(tx,firm,actor,"dispatch","");
          await runDueCampaigns(tx,firm);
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
