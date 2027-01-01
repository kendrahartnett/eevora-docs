import assert from "node:assert/strict";
import { test } from "node:test";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { changeItemStatus, issueRequest } from "../app/checklist.ts";
import { routineReminderEligible } from "../app/checklist.ts";
import { runMailCommand } from "../app/synthetic-mail.ts";
import { runDueCampaigns } from "../app/campaigns.ts";
import { createSyntheticLink, hashLink } from "../app/client-link.ts";
import { createDraftRequest, publishTemplate } from "../app/request-templates.ts";
import { saveClient, setClientLifecycle, setReminderPause } from "../app/client-operations.ts";

test("client work RLS isolates reads and writes on a reused physical connection", async () => {
  const pool = new pg.Pool({ host: "127.0.0.1", port: 55432, database: "eevora_synthetic", user: "eevora_local", max: 1 });
  const db = await pool.connect();
  const firms = [["demo-northline", "northline-staff"], ["demo-cedar", "cedar-staff"]];
  const tables = ["clients", "engagements", "requests"];
  const inserts = [
    "INSERT INTO clients (firm_id, display_name, relationship) VALUES ($1, 'Synthetic client', 'current') RETURNING id",
    "INSERT INTO engagements (firm_id, client_id, tax_year, service_type) VALUES ($1, $2, 2026, 'tax') RETURNING id",
    "INSERT INTO requests (firm_id, engagement_id) VALUES ($1, $2) RETURNING id",
  ];
  const scope = ([firm, user]) => db.query("SELECT set_config('eevora.firm_id',$1,true), set_config('eevora.user_id',$2,true)", [firm, user]);
  try {
    await db.query("BEGIN");
    await db.query("UPDATE memberships SET can_waive_documents=(user_id='northline-staff'), role=CASE WHEN user_id='northline-staff' THEN 'admin' ELSE 'staff' END WHERE user_id IN ('northline-staff','cedar-staff')");
    await db.query("SET LOCAL ROLE eevora_demo");
    const ids = [];
    for (const identity of firms) {
      await scope(identity);
      const records = [];
      for (const insert of inserts) {
        records.push((await db.query(insert, [identity[0], ...records.slice(-1)])).rows[0].id);
      }
      ids.push(records);
    }
    await scope(firms[0]);
    for (const [index, table] of tables.entries()) {
      assert.equal((await db.query(`SELECT id FROM ${table} WHERE id=$1`, [ids[0][index]])).rowCount, 1);
      assert.equal((await db.query(`SELECT id FROM ${table} WHERE id=$1`, [ids[1][index]])).rowCount, 0);
      assert.equal((await db.query(`UPDATE ${table} SET updated_at=now() WHERE id=$1`, [ids[1][index]])).rowCount, 0);
      await db.query("SAVEPOINT blocked");
      await assert.rejects(db.query(`UPDATE ${table} SET firm_id=$1 WHERE id=$2`, [firms[1][0], ids[0][index]]), { code: "42501" });
      await db.query("ROLLBACK TO SAVEPOINT blocked");
      await assert.rejects(db.query(inserts[index], [firms[1][0], ...ids[1].slice(Math.max(0,index-1),index)]), { code: "42501" });
      await db.query("ROLLBACK TO SAVEPOINT blocked");
      if (index > 0) {
        await assert.rejects(db.query(inserts[index], [firms[0][0], ids[1][index-1]]), { code: "23503" });
        await db.query("ROLLBACK TO SAVEPOINT blocked");
      }
      await db.query("RELEASE SAVEPOINT blocked");
    }
    await scope(firms[1]);
    const otherItem = (await db.query("INSERT INTO request_items (firm_id,request_id,label) VALUES ($1,$2,'Synthetic W-2') RETURNING id", [firms[1][0], ids[1][2]])).rows[0].id;
    await scope(firms[0]);
    const ownItem = (await db.query("INSERT INTO request_items (firm_id,request_id,label) VALUES ($1,$2,'Synthetic W-2') RETURNING id", [firms[0][0], ids[0][2]])).rows[0].id;
    const tx = drizzle(db);
    assert.equal(await changeItemStatus(tx, ...firms[0], ownItem, 1, "accepted", ""), false);
    assert.equal(await changeItemStatus(tx, ...firms[0], ownItem, 1, "received", "In person"), true);
    assert.equal(await changeItemStatus(tx, ...firms[0], ownItem, 1, "accepted", ""), false);
    assert.equal(await changeItemStatus(tx, ...firms[0], ownItem, 2, "accepted", ""), true);
    assert.equal(await changeItemStatus(tx, ...firms[0], otherItem, 1, "received", "In person"), false);
    assert.equal((await db.query("SELECT * FROM request_items WHERE id=$1", [otherItem])).rowCount, 0);
    assert.equal((await db.query("UPDATE request_items SET status='received' WHERE id=$1", [otherItem])).rowCount, 0);
    assert.equal((await db.query("SELECT * FROM request_item_events WHERE item_id=$1", [ownItem])).rowCount, 2);
    await scope(firms[1]);
    assert.equal((await db.query("SELECT * FROM request_item_events WHERE item_id=$1", [ownItem])).rowCount, 0);
    assert.equal(await changeItemStatus(tx, ...firms[1], otherItem, 1, "waived", "Not applicable"), false);
    assert.equal(await issueRequest(tx, ...firms[1], ids[0][2], 1), false);
    await db.query("SAVEPOINT blocked");
    await assert.rejects(db.query("INSERT INTO request_items (firm_id,request_id,label) VALUES ($1,$2,'Synthetic')", [firms[0][0],ids[0][2]]), { code: "42501" });
    await db.query("ROLLBACK TO SAVEPOINT blocked");
    await assert.rejects(db.query("INSERT INTO request_items (firm_id,request_id,label) VALUES ($1,$2,'Synthetic')", [firms[1][0],ids[0][2]]), { code: "23503" });
    await db.query("ROLLBACK TO SAVEPOINT blocked");
    await db.query("RELEASE SAVEPOINT blocked");
    await scope(firms[0]);
    const insertItem = async label => (await db.query("INSERT INTO request_items (firm_id,request_id,label) VALUES ($1,$2,$3) RETURNING id", [firms[0][0],ids[0][2],label])).rows[0].id;
    const waived = await insertItem("Synthetic waiver");
    const pending = await insertItem("Synthetic missing item");
    assert.equal(await changeItemStatus(tx, ...firms[0], waived, 1, "waived", " "), false);
    assert.equal(await changeItemStatus(tx, ...firms[0], waived, 1, "waived", "Not applicable"), true);
    assert.equal(await issueRequest(tx, ...firms[0], ids[0][2], 1), true);
    assert.equal(await issueRequest(tx, ...firms[0], ids[0][2], 1), false);
    assert.deepEqual((await db.query("SELECT status FROM request_items WHERE id=$1", [waived])).rows, [{ status: "waived" }]);
    assert.deepEqual((await db.query("SELECT status,version FROM request_items WHERE id=$1", [pending])).rows, [{ status: "requested", version: 2 }]);
    assert.equal((await db.query("SELECT status FROM requests WHERE id=$1", [ids[0][2]])).rows[0].status, "issued");
    const outbox = () => db.query("SELECT o.event_id FROM checklist_recalculation_outbox o JOIN request_item_events e ON (e.firm_id,e.id)=(o.firm_id,o.event_id) WHERE e.item_id=ANY($1::uuid[])", [[ownItem,waived,pending]]);
    assert.equal((await outbox()).rowCount, 4);
    assert.equal(await publishTemplate(tx, firms[0][0], "Synthetic template", "W-2\n1099"), true);
    const template = (await db.query("SELECT id FROM request_templates WHERE name='Synthetic template'")).rows[0].id;
    assert.equal(await createDraftRequest(tx, firms[0][0], ids[0][1], { id: template, version: 1 }), true);
    const previousYear = (await db.query("INSERT INTO engagements(firm_id,client_id,tax_year,service_type) VALUES ($1,$2,2025,'tax') RETURNING id",[firms[0][0],ids[0][0]])).rows[0].id;
    assert.equal(await publishTemplate(tx, firms[0][0], "Synthetic template", "Revised checklist", template), true);
    assert.equal(await createDraftRequest(tx, firms[0][0], previousYear, { id: template, version: 2 }), true);
    const copies = (await db.query("SELECT e.tax_year,i.label FROM request_items i JOIN requests r ON (i.firm_id,i.request_id)=(r.firm_id,r.id) JOIN engagements e ON (e.firm_id,e.id)=(r.firm_id,r.engagement_id) WHERE r.template_id=$1 ORDER BY e.tax_year,i.label", [template])).rows;
    assert.deepEqual(copies, [{tax_year:2025,label:"Revised checklist"},{tax_year:2026,label:"1099"},{tax_year:2026,label:"W-2"}]);
    assert.equal(await saveClient(tx, firms[0][0], { id: ids[1][0], name:"Blocked", email:"", relationship:"current", allowed:false }), false);
    assert.equal(await setClientLifecycle(tx, firms[0][0], ids[0][0], false), true);
    assert.equal(await createDraftRequest(tx, firms[0][0], ids[0][1]), false);
    assert.equal(await setClientLifecycle(tx, firms[0][0], ids[0][0], true), true);
    assert.equal(await setReminderPause(tx, firms[0][0], "request", ids[0][2], true), true);
    assert.equal(await setReminderPause(tx, firms[0][0], "request", ids[1][2], true), false);
    const [firm,actor] = firms[0];
    const command = (action, id = "", options = {}) => runMailCommand(tx, firm, actor, action, id, {now:new Date("2099-12-09T16:00:00Z"), ...options});
    assert.equal(await saveClient(tx, firm, {id:ids[0][0],name:"Synthetic email client",relationship:"current",email:"demo@example.invalid",allowed:true}),true);
    const token = await createSyntheticLink(tx,firm,ids[0][2]);
    assert.ok(token);
    assert.equal(await createSyntheticLink(tx,firm,ids[1][2]),null);
    await db.query("SET LOCAL ROLE eevora_link_reader");
    const checklist = (await db.query("SELECT * FROM read_synthetic_checklist_with_client_scope($1)",[hashLink(token)])).rows;
    assert.ok(checklist.length > 0);
    assert.deepEqual([...new Set(checklist.map(row => row.firm_id))], [firm]);
    assert.deepEqual([...new Set(checklist.map(row => row.client_id))], [ids[0][0]]);
    await db.query("RESET ROLE");
    await db.query("INSERT INTO synthetic_client_portal_access(firm_id,client_id,subject) VALUES ($1,$2,$3)",
      [firm, ids[0][0], "auth0|synthetic-client-a"]);
    await db.query("INSERT INTO synthetic_client_portal_access(firm_id,client_id,subject) VALUES ($1,$2,$3)",
      [firms[1][0], ids[1][0], "auth0|synthetic-client-b"]);
    const sameFirmClient = (await db.query(
      "INSERT INTO clients(firm_id,display_name,relationship,contact_email) VALUES ($1,'Synthetic same-firm client','current','same-firm@example.invalid') RETURNING id",
      [firm])).rows[0].id;
    await db.query("INSERT INTO synthetic_client_portal_access(firm_id,client_id,subject) VALUES ($1,$2,$3)",
      [firm, sameFirmClient, "auth0|synthetic-client-c"]);
    await db.query("SET LOCAL ROLE eevora_link_reader");
    const readAuthenticated = (subject) => db.query(
      "SELECT * FROM read_authenticated_synthetic_checklist($1,$2)", [hashLink(token), subject]);
    assert.deepEqual((await readAuthenticated("auth0|synthetic-client-a")).rows, checklist);
    assert.equal((await readAuthenticated("auth0|synthetic-client-b")).rowCount, 0);
    assert.equal((await readAuthenticated("auth0|synthetic-client-c")).rowCount, 0);
    assert.equal((await readAuthenticated(null)).rowCount, 0);
    const uploadItems = (await db.query("SELECT * FROM authenticated_synthetic_submission_items($1,$2)",
      [hashLink(token), "auth0|synthetic-client-a"])).rows;
    assert.ok(uploadItems.length > 0);
    const stage = async (subject) => (await db.query(
      "SELECT stage_private_synthetic_document($1,$2,$3,$4) AS staged",
      [hashLink(token), uploadItems[0].id, subject, Buffer.from("EEVORADOCS SYNTHETIC DOCUMENT\n")])).rows[0].staged;
    assert.equal(await stage("auth0|synthetic-client-c"), false);
    await db.query("SAVEPOINT synthetic_quarantine_test");
    assert.equal(await stage("auth0|synthetic-client-a"), true);
    await db.query("ROLLBACK TO SAVEPOINT synthetic_quarantine_test");
    const upload = async (subject) => (await db.query(
      "SELECT record_authenticated_synthetic_submission($1,$2,$3) AS received",
      [hashLink(token), uploadItems[0].id, subject])).rows[0].received;
    assert.equal(await upload(null), false);
    assert.equal(await upload("auth0|synthetic-client-b"), false);
    assert.equal(await upload("auth0|synthetic-client-c"), false);
    await db.query("SAVEPOINT synthetic_upload_test");
    assert.equal(await upload("auth0|synthetic-client-a"), true);
    assert.equal(await upload("auth0|synthetic-client-a"), false);
    assert.equal(await stage("auth0|synthetic-client-a"), false);
    await db.query("ROLLBACK TO SAVEPOINT synthetic_upload_test");
    await db.query("RESET ROLE");
    await db.query("UPDATE synthetic_client_portal_access SET revoked_at=now() WHERE firm_id=$1 AND client_id=$2", [firm, ids[0][0]]);
    await db.query("SET LOCAL ROLE eevora_link_reader");
    assert.equal((await readAuthenticated("auth0|synthetic-client-a")).rowCount, 0);
    assert.equal(await upload("auth0|synthetic-client-a"), false);
    assert.equal((await db.query("SELECT * FROM read_synthetic_checklist($1)",[hashLink("unrelated")])).rowCount,0);
    await db.query("SET LOCAL ROLE eevora_demo");
    await db.query("UPDATE synthetic_client_links SET revoked=true WHERE token_hash=$1",[hashLink(token)]);
    await db.query("SET LOCAL ROLE eevora_link_reader");
    assert.equal((await db.query("SELECT * FROM read_synthetic_checklist($1)",[hashLink(token)])).rowCount,0);
    await db.query("SET LOCAL ROLE eevora_demo");
    const expired = await createSyntheticLink(tx,firm,ids[0][2]);
    await db.query("RESET ROLE");
    await db.query("UPDATE synthetic_client_links SET expires_at=now()-interval '1 second' WHERE token_hash=$1",[hashLink(expired)]);
    await db.query("SET LOCAL ROLE eevora_link_reader");
    assert.equal((await db.query("SELECT * FROM read_synthetic_checklist($1)",[hashLink(expired)])).rowCount,0);
    await db.query("SET LOCAL ROLE eevora_demo");
    await db.query("UPDATE clients SET annual_outreach_allowed=true WHERE id=$1",[ids[0][0]]);
    for (const state of ["scheduled","scheduled","paused"]) {
      await db.query("INSERT INTO annual_campaigns(firm_id,season,segment,subject,body,due_at,state,approved_by) VALUES ($1,9998,'current','Synthetic','$test',now(),$2,$3)",[firm,state,actor]);
    }
    assert.equal(await runDueCampaigns(tx,firm),2);
    assert.equal(await runDueCampaigns(tx,firm),0);
    assert.deepEqual((await db.query("SELECT simulated FROM annual_campaign_runs ORDER BY simulated")).rows,[{simulated:0},{simulated:1}]);
    await scope(firms[1]);
    assert.equal((await db.query("SELECT * FROM annual_campaign_runs")).rowCount,0);
    await scope(firms[0]);
    assert.equal(await command("automatic"),false);
    assert.equal(await setReminderPause(tx, firm, "request", ids[0][2], false),true);
    await command("plan");
    await command("plan");
    const draft = (await db.query("SELECT id,state FROM synthetic_mail WHERE item_id=$1",[pending])).rows;
    assert.equal(draft.length,1);
    assert.equal(draft[0].state,"draft");
    assert.equal(await command("publish","",{subject:"Version two",body:"Synthetic body"}),true);
    assert.equal((await db.query("SELECT template_version FROM synthetic_mail WHERE id=$1",[draft[0].id])).rows[0].template_version,1);
    await command("dispatch");
    assert.equal((await db.query("SELECT state FROM synthetic_mail WHERE id=$1",[draft[0].id])).rows[0].state,"draft");
    await scope(firms[1]);
    assert.equal(await runMailCommand(tx,...firms[1],"approve",draft[0].id),false);
    assert.equal((await db.query("SELECT id FROM synthetic_mail WHERE id=$1",[draft[0].id])).rowCount,0);
    await scope(firms[0]);
    assert.equal(await command("approve",draft[0].id),true);
    assert.equal(await command("dispatch","",{now:new Date("2099-12-09T03:00:00Z")}),false);
    await command("pause");
    assert.equal(await command("dispatch"),false);
    await command("resume");
    await command("dispatch");
    const dispatched = (await db.query("SELECT state,simulated_at FROM synthetic_mail WHERE id=$1",[draft[0].id])).rows[0];
    assert.equal(dispatched.state,"simulated");
    assert.equal((await db.query("SELECT event FROM synthetic_delivery_events WHERE message_id=$1",[draft[0].id])).rows[0].event,"simulated_delivered");
    await command("dispatch");
    assert.deepEqual((await db.query("SELECT state,simulated_at FROM synthetic_mail WHERE id=$1",[draft[0].id])).rows[0],dispatched);
    await command("plan");
    assert.deepEqual((await db.query("SELECT stage,template_version FROM synthetic_mail WHERE item_id=$1 ORDER BY stage",[pending])).rows,
      [{stage:1,template_version:1},{stage:2,template_version:2}]);
    assert.equal(await issueRequest(tx, firm, actor, (await db.query("SELECT id FROM requests WHERE engagement_id=$1",[previousYear])).rows[0].id, 1),true);
    await command("plan");
    const stale = (await db.query("SELECT id,item_id FROM synthetic_mail WHERE state='draft' AND item_id<>$1",[pending])).rows[0];
    await command("approve",stale.id);
    assert.equal(await changeItemStatus(tx,firm,actor,stale.item_id,2,"received","Synthetic receipt"),true);
    await command("dispatch");
    assert.equal((await db.query("SELECT state FROM synthetic_mail WHERE id=$1",[stale.id])).rows[0].state,"suppressed");
    assert.equal((await db.query("SELECT event FROM synthetic_delivery_events WHERE message_id=$1",[stale.id])).rows[0].event,"simulated_suppressed");
    const eligibility = {status:"issued", client_status:"active", client_paused:false, reminders_paused:false};
    assert.equal(routineReminderEligible({status:"requested"}, eligibility), true);
    for (const status of ["received","accepted","waived","needs_replacement","missing"]) assert.equal(routineReminderEligible({status}, eligibility), false);
    for (const key of ["client_paused","reminders_paused"]) assert.equal(routineReminderEligible({status:"requested"}, {...eligibility,[key]:true}), false);
    await scope(firms[1]);
    assert.equal(await createDraftRequest(tx, firms[1][0], ids[1][1], {id:template,version:1}), false);
    assert.equal((await db.query("SELECT id FROM request_templates WHERE id=$1",[template])).rowCount,0);
    assert.equal((await outbox()).rowCount, 0);
    await db.query("ROLLBACK");
    await db.query("SET ROLE eevora_demo");
    tables.push("request_items", "request_item_events");
    await scope([firms[1][0], firms[0][1]]);
    for (const table of tables) assert.equal((await db.query(`SELECT id FROM ${table}`)).rowCount, 0);
    assert.equal((await db.query("SELECT * FROM checklist_recalculation_outbox")).rowCount, 0);
    await db.query("RESET ROLE");
    assert.equal((await db.query("SELECT id FROM requests WHERE id=$1", [ids[0][2]])).rowCount, 0);
    assert.equal((await outbox()).rowCount, 0);
  } finally {
    await db.query("ROLLBACK");
    db.release();
    await pool.end();
  }
});
