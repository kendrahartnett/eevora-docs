import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
import { demoAccounts } from "../app/local-db.ts";

const config = { host: "127.0.0.1", port: 55432, user: "eevora_local" };
const admin = new pg.Client({ ...config, database: "postgres" });
await admin.connect();
try {
  if (!(await admin.query("SELECT 1 FROM pg_roles WHERE rolname = 'eevora_demo'")).rowCount) {
    await admin.query("CREATE ROLE eevora_demo LOGIN NOSUPERUSER NOBYPASSRLS");
  }
  if (!(await admin.query("SELECT 1 FROM pg_database WHERE datname = 'eevora_synthetic'")).rowCount) {
    await admin.query("CREATE DATABASE eevora_synthetic");
  }
} finally { await admin.end(); }

const db = new pg.Client({ ...config, database: "eevora_synthetic" });
await db.connect();
try {
  await db.query("BEGIN");
  await db.query("SELECT pg_advisory_xact_lock(77001)");
  await db.query("CREATE TABLE IF NOT EXISTS local_migrations (name text PRIMARY KEY)");
  const dir = new URL("../drizzle/", import.meta.url);
  for (const name of (await readdir(dir)).filter(name => name.endsWith(".sql")).sort()) {
    if ((await db.query("SELECT 1 FROM local_migrations WHERE name = $1", [name])).rowCount) continue;
    await db.query(await readFile(new URL(name, dir), "utf8"));
    await db.query("INSERT INTO local_migrations VALUES ($1)", [name]);
  }
  for (const account of demoAccounts) {
    await db.query("INSERT INTO firms VALUES ($1, $2) ON CONFLICT DO NOTHING", [account.firmId, account.firmName]);
    await db.query("INSERT INTO memberships VALUES ($1, $2, true) ON CONFLICT DO NOTHING", [account.id, account.firmId]);
    await db.query("INSERT INTO memberships(user_id,firm_id,active,role) VALUES ('synthetic-mail-worker',$1,true,'admin') ON CONFLICT DO NOTHING",[account.firmId]);
  }
  await db.query("GRANT SELECT ON firms, memberships TO eevora_demo");
  await db.query("GRANT SELECT, INSERT, UPDATE ON clients, engagements, requests TO eevora_demo");
  await db.query("GRANT SELECT, INSERT ON request_items, request_item_events TO eevora_demo");
  await db.query("GRANT UPDATE (status, version) ON request_items TO eevora_demo");
  await db.query("GRANT SELECT, INSERT ON checklist_recalculation_outbox TO eevora_demo");
  await db.query("GRANT SELECT, INSERT ON request_templates, request_template_versions, client_operation_events TO eevora_demo");
  await db.query("GRANT SELECT, INSERT, UPDATE ON synthetic_mail, synthetic_mail_settings TO eevora_demo");
  await db.query("GRANT SELECT, INSERT ON synthetic_email_templates, synthetic_delivery_events TO eevora_demo");
  await db.query("GRANT SELECT, INSERT, UPDATE ON annual_campaigns TO eevora_demo");
  await db.query("GRANT SELECT, INSERT ON annual_campaign_runs, annual_campaign_recipients TO eevora_demo");
  await db.query("GRANT SELECT, INSERT ON synthetic_client_links TO eevora_demo");
  await db.query("GRANT UPDATE (revoked) ON synthetic_client_links TO eevora_demo");
  await db.query("GRANT UPDATE (name) ON request_templates TO eevora_demo");
  await db.query("GRANT SELECT, INSERT, DELETE ON sessions TO eevora_demo");
  await db.query("COMMIT");
} catch (error) {
  await db.query("ROLLBACK");
  throw error;
} finally { await db.end(); }
