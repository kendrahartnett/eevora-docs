import { readFile, readdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { previewDatabaseUrl } from "../app/preview-config.ts";
import { demoAccounts } from "../app/local-db.ts";

const connectionString = previewDatabaseUrl(process.env.EEVORA_PREVIEW_DIRECT_URL, "neondb_owner", false);
const db = new pg.Client({ connectionString });
await db.connect();
try {
  await db.query("BEGIN");
  await db.query("SELECT pg_advisory_xact_lock(77001)");
  await db.query("CREATE TABLE IF NOT EXISTS local_migrations (name text PRIMARY KEY)");
  await db.query(`DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='eevora_demo') THEN
      CREATE ROLE eevora_demo LOGIN NOSUPERUSER NOBYPASSRLS;
    END IF;
  END $$`);
  const dir = new URL("../drizzle/", import.meta.url);
  const migrations = (await readdir(dir)).filter(name => name.endsWith(".sql")).sort();
  for (const name of migrations) {
    if ((await db.query("SELECT 1 FROM local_migrations WHERE name=$1", [name])).rowCount) continue;
    let migration = await readFile(new URL(name, dir), "utf8");
    if (name === "0008_worker_privileges.sql") {
      migration = migration.replace("CREATE SCHEMA eevora_jobs AUTHORIZATION eevora_worker;",
        "CREATE SCHEMA eevora_jobs; GRANT USAGE, CREATE ON SCHEMA eevora_jobs TO eevora_worker;");
    }
    await db.query(migration);
    await db.query("INSERT INTO local_migrations VALUES ($1)", [name]);
  }
  await db.query(`
    GRANT USAGE ON SCHEMA public TO eevora_demo, eevora_link_reader, eevora_worker;
    GRANT SELECT ON firms,memberships TO eevora_demo;
    GRANT SELECT,INSERT,UPDATE ON clients,engagements,requests,synthetic_mail,synthetic_mail_settings,annual_campaigns TO eevora_demo;
    GRANT SELECT,INSERT ON request_items,request_item_events,checklist_recalculation_outbox,
      request_templates,request_template_versions,client_operation_events,synthetic_email_templates,
      synthetic_delivery_events,annual_campaign_runs,annual_campaign_recipients,synthetic_client_links TO eevora_demo;
    GRANT UPDATE(status,version) ON request_items TO eevora_demo;
    GRANT UPDATE(name) ON request_templates TO eevora_demo;
    GRANT UPDATE(revoked) ON synthetic_client_links TO eevora_demo;
    REVOKE EXECUTE ON FUNCTION public.record_synthetic_submission(text,uuid), public.synthetic_submission_items(text)
      FROM eevora_link_reader;
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='preview_synthetic_contacts') THEN
        ALTER TABLE clients ADD CONSTRAINT preview_synthetic_contacts
          CHECK (contact_email IS NULL OR contact_email LIKE '%@example.invalid');
      END IF;
    END $$;
  `);
  // Neon administrators cannot bypass FORCE RLS. The owner also executes the
  // existing hash-scoped SECURITY DEFINER checklist reader.
  await db.query(`DO $$ DECLARE rel text; BEGIN
    FOREACH rel IN ARRAY ARRAY['firms','memberships','clients','engagements','requests','request_items','synthetic_client_links'] LOOP
      IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=rel AND policyname='preview_database_owner') THEN
        EXECUTE format('CREATE POLICY preview_database_owner ON public.%I TO neondb_owner USING (true) WITH CHECK (true)',rel);
      END IF;
    END LOOP;
  END $$`);
  for (const { firmId, firmName } of demoAccounts) {
    await db.query("INSERT INTO firms VALUES ($1,$2) ON CONFLICT DO NOTHING", [firmId,firmName]);
    await db.query("INSERT INTO memberships(user_id,firm_id,active,role) VALUES ('synthetic-mail-worker',$1,true,'admin') ON CONFLICT DO NOTHING", [firmId]);
  }
  const subject = process.env.EEVORA_PREVIEW_AUTH0_SUBJECT;
  if (subject) {
    if (!/^auth0\|[A-Za-z0-9_-]+$/.test(subject)) throw new Error("Expected a synthetic Auth0 database user subject");
    for (const { firmId } of demoAccounts) {
      await db.query(`INSERT INTO memberships(user_id,firm_id,active,role) VALUES ($1,$2,true,'owner')
        ON CONFLICT (user_id,firm_id) DO NOTHING`, [subject,firmId]);
    }
  }
  const { rows } = await db.query("SELECT name FROM local_migrations ORDER BY name");
  if (JSON.stringify(rows.map(row => row.name)) !== JSON.stringify(migrations)) throw new Error("Unexpected preview migration inventory");
  const output = {};
  if (process.argv.includes("--issue-runtime-credentials")) {
    for (const [role, key] of [["eevora_demo", "EEVORA_DATABASE_URL"], ["eevora_link_reader", "EEVORA_LINK_DATABASE_URL"], ["eevora_worker", "EEVORA_CHECKLIST_DATABASE_URL"]]) {
      const password = randomBytes(32).toString("hex");
      await db.query(`ALTER ROLE ${role} PASSWORD '${password}'`);
      const url = new URL(connectionString);
      url.username = role;
      url.password = password;
      if (role !== "eevora_worker") url.hostname = url.hostname.replace(".", "-pooler.");
      output[key] = url.toString();
    }
  }
  await db.query("COMMIT");
  if (Object.keys(output).length) {
    // Bootstrap callers pipe this JSON to secret stores without displaying it.
    process.stdout.write(JSON.stringify(output));
  } else console.log(`Verified ${migrations.length} preview migrations.`);
} catch (error) {
  await db.query("ROLLBACK");
  console.error("Preview migration failed:", error.code, error.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
