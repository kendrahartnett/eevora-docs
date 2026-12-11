import { PgBoss } from "pg-boss";
import pg from "pg";
import { previewDatabaseUrl } from "../app/preview-config.ts";

const queue = "synthetic-checklist-recalculation";
const connectionString = process.env.EEVORA_CHECKLIST_DATABASE_URL
  ? previewDatabaseUrl(process.env.EEVORA_CHECKLIST_DATABASE_URL, "eevora_worker", false)
  : "postgresql://eevora_worker@127.0.0.1:55432/eevora_synthetic";

export async function startChecklistWorker() {
  const pool = new pg.Pool({ connectionString });
  const boss = new PgBoss({ connectionString, schema: "eevora_jobs", createSchema: false });
  boss.on("error", () => console.error("Local checklist queue error"));
  try {
    await boss.start();
    await boss.createQueue(queue + "-failed");
    await boss.createQueue(queue, { retryLimit: 3, retryDelay: 2, retryBackoff: true, deadLetter: queue + "-failed" });
    await boss.work(queue, { pollingIntervalSeconds: 1, batchSize: 25 }, async jobs => {
      for (const { data } of jobs) {
        if (!data || typeof data.firmId !== "string" || typeof data.eventId !== "string") throw new Error("Invalid checklist job");
        // The composite key scopes completion to the event's firm. No external side effects.
        await pool.query("UPDATE checklist_recalculation_outbox SET processed_at=now() WHERE firm_id=$1 AND event_id=$2 AND processed_at IS NULL", [data.firmId, data.eventId]);
      }
    });
  } catch (error) {
    await boss.stop();
    await pool.end();
    throw error;
  }
  return {
    async dispatch() {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const { rows } = await client.query("SELECT firm_id,event_id FROM checklist_recalculation_outbox WHERE queued_at IS NULL ORDER BY created_at LIMIT 25 FOR UPDATE SKIP LOCKED");
        for (const row of rows) {
          await boss.send(queue, { firmId: row.firm_id, eventId: row.event_id }, { db: { executeSql: (text, values) => client.query(text, values) } });
          await client.query("UPDATE checklist_recalculation_outbox SET queued_at=now() WHERE firm_id=$1 AND event_id=$2", [row.firm_id, row.event_id]);
        }
        await client.query("COMMIT");
        return rows.length;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally { client.release(); }
    },
    async stop() { await boss.stop(); await pool.end(); },
  };
}

if (process.argv[1] && import.meta.url === (await import("node:url")).pathToFileURL(process.argv[1]).href) {
  const worker = await startChecklistWorker();
  const abort = new AbortController();
  process.once("SIGINT", () => abort.abort());
  process.once("SIGTERM", () => abort.abort());
  const { setTimeout } = await import("node:timers/promises");
  try {
    while (!abort.signal.aborted) {
      await worker.dispatch();
      await setTimeout(1000, undefined, { signal: abort.signal }).catch(error => {
        if (error.name !== "AbortError") throw error;
      });
    }
  } finally { await worker.stop(); }
}
