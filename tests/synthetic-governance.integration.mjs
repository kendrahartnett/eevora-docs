import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import pg from "pg";

test("synthetic export and retention enforce firm and owner scope on a reused connection", async () => {
  const pool = new pg.Pool({ host: "127.0.0.1", port: 55432, database: "eevora_synthetic", user: "eevora_local", max: 1 });
  const db = await pool.connect();
  const firms = ["demo-northline", "demo-cedar"];
  const owners = [randomUUID(), randomUUID()];
  const fixtures = [];
  const scope = (firm, actor) => db.query("SELECT set_config('eevora.firm_id',$1,true), set_config('eevora.user_id',$2,true)", [firm, actor]);
  const exportFirm = async firm => (await db.query("SELECT public.export_synthetic_firm($1) AS result", [firm])).rows[0].result;
  const purge = async firm => (await db.query("SELECT public.purge_synthetic_links($1) AS result", [firm])).rows[0].result;
  try {
    await db.query("BEGIN");
    // Fixtures use isolated firms so existing workspace roles and data remain intact.
    for (const index of firms.keys()) {
      firms[index] += "-" + randomUUID();
      const firm = firms[index];
      await db.query("INSERT INTO firms VALUES ($1,'Synthetic governance firm')", [firm]);
      await db.query("INSERT INTO memberships(user_id,firm_id,active,role) VALUES ($1,$2,true,'owner'), ('governance-staff',$2,true,'staff'), ('governance-inactive',$2,false,'admin'), ('governance-admin',$2,true,'admin')", [owners[index], firm]);
      const { id: client } = (await db.query("INSERT INTO clients(firm_id,display_name,relationship,contact_email) VALUES ($1,'Synthetic export client','current','private@example.invalid') RETURNING id", [firm])).rows[0];
      const { id: engagement } = (await db.query("INSERT INTO engagements(firm_id,client_id,tax_year,service_type) VALUES ($1,$2,2026,'tax') RETURNING id", [firm,client])).rows[0];
      const { id: request } = (await db.query("INSERT INTO requests(firm_id,engagement_id) VALUES ($1,$2) RETURNING id", [firm,engagement])).rows[0];
      const { id: item } = (await db.query("INSERT INTO request_items(firm_id,request_id,label) VALUES ($1,$2,'Synthetic checklist item') RETURNING id", [firm,request])).rows[0];
      await db.query(`INSERT INTO synthetic_client_links (firm_id,request_id,token_hash,expires_at)
        VALUES ($1,$2,$3,now()-interval '24 hours'), ($1,$2,$4,now()-interval '23 hours'),
          ($1,$2,$5,now()+interval '1 hour')`, [firm,request,firm+"-expired",firm+"-recent",firm+"-active"]);
      fixtures.push({client,engagement,request,item});
    }
    await db.query("SET LOCAL ROLE eevora_demo");
    for (const actor of [owners[1], "governance-staff", "governance-admin", "governance-inactive"]) {
      await scope(firms[0], actor);
      assert.equal(await exportFirm(firms[0]), null);
      assert.equal(await purge(firms[0]), null);
      assert.equal((await db.query("DELETE FROM synthetic_client_links WHERE firm_id=$1", [firms[0]])).rowCount, 0);
    }
    for (const index of firms.keys()) {
      const firm = firms[index];
      const other = firms[1-index];
      await scope(firm, owners[index]);
      assert.equal(await exportFirm(other), null);
      assert.equal(await purge(other), null);
      const data = await exportFirm(firm);
      const {client,engagement,request,item} = fixtures[index];
      assert.deepEqual(Object.keys(data).sort(), ["checklistItems","clients","engagements","firmId","requests","schemaVersion"]);
      assert.equal(data.schemaVersion, 1);
      assert.equal(data.firmId, firm);
      assert.deepEqual(data.clients, [{ id: client, display_name: "Synthetic export client", relationship: "current", status: "active" }]);
      assert.deepEqual(data.engagements.map(row => [row.id,row.client_id]), [[engagement,client]]);
      assert.deepEqual(data.requests.map(row => [row.id,row.engagement_id]), [[request,engagement]]);
      assert.deepEqual(data.checklistItems.map(row => [row.id,row.request_id]), [[item,request]]);
      assert.equal(await purge(firm), 1);
      assert.equal(await purge(firm), 0);
      assert.deepEqual((await db.query("SELECT token_hash FROM synthetic_client_links ORDER BY token_hash")).rows.map(row=>row.token_hash),
        [firm+"-active",firm+"-recent"]);
    }
    await db.query("RESET ROLE");
    const audit = await db.query("SELECT firm_id,actor_id,action,affected_count FROM synthetic_governance_events WHERE firm_id = ANY($1)", [firms]);
    for (const index of firms.keys()) {
      const rows = audit.rows.filter(row => row.firm_id === firms[index]);
      assert.ok(rows.every(row => row.actor_id === owners[index]));
      assert.deepEqual(rows.map(row => [row.action,row.affected_count]).sort(), [["export",4],["purge_expired_links",0],["purge_expired_links",1]]);
    }
  } finally {
    await db.query("ROLLBACK");
    db.release();
    await pool.end();
  }
});
