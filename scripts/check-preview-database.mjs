import assert from "node:assert/strict";
import pg from "pg";
import { previewDatabaseUrl } from "../app/preview-config.ts";

const runtime = new pg.Pool({ connectionString: previewDatabaseUrl(process.env.EEVORA_DATABASE_URL, "eevora_demo", true), max: 1 });
const guest = new pg.Pool({ connectionString: previewDatabaseUrl(process.env.EEVORA_LINK_DATABASE_URL, "eevora_link_reader", true), max: 1 });
try {
  const connection = await runtime.connect();
  try {
    for (const [firm, other] of [["demo-northline", "demo-cedar"], ["demo-cedar", "demo-northline"]]) {
      await connection.query("BEGIN");
      try {
        await connection.query("SELECT set_config('eevora.user_id','synthetic-mail-worker',true), set_config('eevora.firm_id',$1,true)", [firm]);
        assert.deepEqual((await connection.query("SELECT id FROM firms")).rows, [{id: firm}]);
        assert.equal((await connection.query("SELECT 1 FROM memberships WHERE firm_id=$1 AND active", [firm])).rowCount, 1);
        const insert = "INSERT INTO clients(firm_id,display_name,relationship,contact_email) VALUES ($1,'Synthetic smoke test','current',$2)";
        await connection.query(insert, [firm,"smoke@example.invalid"]);
        await connection.query("SAVEPOINT blocked");
        await assert.rejects(connection.query(insert, [other,"smoke@example.invalid"]), { code: "42501" });
        await connection.query("ROLLBACK TO SAVEPOINT blocked");
        await assert.rejects(connection.query(insert, [firm,"smoke@real-domain.test"]), { code: "23514" });
      } finally {
        await connection.query("ROLLBACK");
      }
      assert.equal((await connection.query("SELECT id FROM firms")).rowCount, 0);
    }
  } finally {
    connection.release();
  }
  assert.equal((await guest.query("SELECT * FROM public.read_synthetic_checklist('missing')")).rowCount, 0);
  await assert.rejects(guest.query("SELECT public.record_synthetic_submission('missing',NULL)"), { code: "42501" });
  console.log("Verified pooled Neon firm isolation, synthetic contacts, and read-only guest role.");
} finally {
  await Promise.all([runtime.end(), guest.end()]);
}
