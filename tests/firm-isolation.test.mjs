import assert from "node:assert/strict";
import { test } from "node:test";
import { createLocalDb, demoAccounts } from "../app/local-db.ts";
import { getDemoOverview } from "../app/overview-model.ts";

test("synthetic sessions only read their own firm and sign-out revokes access", async t => {
  const db = await createLocalDb();
  t.after(() => db.close());
  assert.equal(await db.signIn("unknown"), null);
  for (const account of demoAccounts) {
    const token = await db.signIn(account.id);
    assert.ok(token);
    assert.equal((await db.getFirm(token, account.firmId)).name, account.firmName);
    for (const other of demoAccounts.filter(other => other !== account)) {
      assert.equal(await db.getFirm(token, other.firmId), null);
    }
    assert.equal(await db.getFirm("forged", account.firmId), null);
    await db.signOut(token);
    assert.equal(await db.getFirm(token, account.firmId), null);
  }
});

test("overview projection excludes another firm's synthetic records", () => {
  assert.equal(getDemoOverview("demo-northline").activeClients, 128);
  assert.ok(Object.values(getDemoOverview("demo-cedar")).every(value => value === 0));
});
