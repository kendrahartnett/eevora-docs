import assert from "node:assert/strict";
import { test } from "node:test";
import pg from "pg";
import { createStandaloneStore, demoAccounts } from "../app/local-db.ts";

test("standalone PostgreSQL fails closed on a reused runtime connection", async t => {
  const pool = new pg.Pool({ host: "127.0.0.1", port: 55432, database: "eevora_synthetic", user: "eevora_demo", max: 1 });
  t.after(() => pool.end());
  const store = createStandaloneStore(pool);
  const [{ id, firmId }, other] = demoAccounts;
  const token = await store.signIn(id);
  const otherToken = await store.signIn(other.id);
  try {
    const before = await pool.query("SELECT pg_backend_pid() AS pid, rolsuper, rolbypassrls FROM pg_roles WHERE rolname=current_user");
    assert.equal(before.rows[0].rolsuper, false);
    assert.equal(before.rows[0].rolbypassrls, false);
    assert.equal((await pool.query("SELECT * FROM firms")).rowCount, 0);
    assert.equal((await store.getFirm(token, firmId)).id, firmId);
    assert.equal(await store.getFirm(token, other.firmId), null);
    assert.equal((await store.getFirm(otherToken, other.firmId)).id, other.firmId);
    assert.equal((await pool.query("SELECT * FROM firms")).rowCount, 0);
    assert.equal((await pool.query("SELECT * FROM memberships")).rowCount, 0);
    assert.equal((await pool.query("SELECT pg_backend_pid() AS pid")).rows[0].pid, before.rows[0].pid);
  } finally {
    await store.signOut(token);
    await store.signOut(otherToken);
  }
});
