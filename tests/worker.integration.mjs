import assert from "node:assert/strict";
import { test } from "node:test";
import pg from "pg";
import { setTimeout } from "node:timers/promises";
import { startChecklistWorker } from "../scripts/checklist-worker.mjs";

test("pg-boss dispatches and processes a committed synthetic checklist event", async () => {
  const db = new pg.Client({ connectionString: "postgresql://eevora_local@127.0.0.1:55432/eevora_synthetic" });
  await db.connect();
  const restricted = new pg.Client({ connectionString: "postgresql://eevora_worker@127.0.0.1:55432/eevora_synthetic" });
  let worker;
  let client;
  let engagement;
  let request;
  let item;
  let event;
  try {
    await restricted.connect();
    for (const table of ["clients","engagements","requests","request_items","request_item_events","memberships","sessions"]) {
      await assert.rejects(restricted.query(`SELECT 1 FROM ${table}`), { code: "42501" });
    }
    await assert.rejects(restricted.query("UPDATE checklist_recalculation_outbox SET firm_id='demo-cedar'"), { code: "42501" });
    client = (await db.query("INSERT INTO clients(firm_id,display_name,relationship) VALUES ('demo-northline','Synthetic worker test','current') RETURNING id")).rows[0].id;
    engagement = (await db.query("INSERT INTO engagements(firm_id,client_id,tax_year,service_type) VALUES ('demo-northline',$1,2026,'tax') RETURNING id",[client])).rows[0].id;
    request = (await db.query("INSERT INTO requests(firm_id,engagement_id) VALUES ('demo-northline',$1) RETURNING id",[engagement])).rows[0].id;
    item = (await db.query("INSERT INTO request_items(firm_id,request_id,label) VALUES ('demo-northline',$1,'Synthetic checklist item') RETURNING id",[request])).rows[0].id;
    event = (await db.query("INSERT INTO request_item_events(firm_id,item_id,actor_id,from_status,to_status) VALUES ('demo-northline',$1,'northline-staff','missing','requested') RETURNING id",[item])).rows[0].id;
    await db.query("INSERT INTO checklist_recalculation_outbox(firm_id,event_id) VALUES ('demo-northline',$1)",[event]);
    worker = await startChecklistWorker();
    assert.ok(await worker.dispatch() >= 1);
    let result;
    for (let attempt = 0; attempt < 20; attempt++) {
      result = (await db.query("SELECT queued_at,processed_at FROM checklist_recalculation_outbox WHERE firm_id='demo-northline' AND event_id=$1",[event])).rows[0];
      if (result.processed_at) break;
      await setTimeout(250);
    }
    assert.ok(result.queued_at);
    assert.ok(result.processed_at);
    await worker.dispatch();
    const repeated = (await db.query("SELECT queued_at,processed_at FROM checklist_recalculation_outbox WHERE firm_id='demo-northline' AND event_id=$1",[event])).rows[0];
    assert.deepEqual(repeated, result);
  } finally {
    await restricted.end();
    if (worker) await worker.stop();
    for (const [table, key, id] of [
      ["checklist_recalculation_outbox","event_id",event],["request_item_events","id",event],["request_items","id",item],
      ["requests","id",request],["engagements","id",engagement],["clients","id",client],
    ]) if (id) await db.query(`DELETE FROM ${table} WHERE firm_id='demo-northline' AND ${key}=$1`,[id]);
    await db.end();
  }
});
