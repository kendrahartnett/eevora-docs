import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "@playwright/test";
import pg from "pg";

const origin = "http://127.0.0.1:3001";
const firm = "demo-northline";
const actor = "northline-staff";
const path = (action, target = firm) => origin + "/synthetic-governance?" + new URLSearchParams({ action, firm: target });
const db = new pg.Client({ host: "127.0.0.1", port: 55432, database: "eevora_synthetic", user: "eevora_local" });
await db.connect();
let browser;
let promoted = false;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const post = url => page.request.post(url, { headers: { Origin: origin } });
  assert.equal((await post(path("export"))).status(), 404);
  await page.goto(origin);
  await page.getByRole("button", { name: "Northline Accounting" }).click();
  await page.getByRole("heading", { name: "Overview" }).waitFor();
  const role = (await db.query("SELECT role FROM memberships WHERE firm_id=$1 AND user_id=$2 AND active", [firm, actor])).rows[0]?.role;
  assert.ok(role);
  if (role !== "owner") {
    assert.equal((await post(path("export"))).status(), 404);
    const result = await db.query("UPDATE memberships SET role='owner' WHERE firm_id=$1 AND user_id=$2 AND role=$3", [firm, actor, role]);
    promoted = result.rowCount === 1;
    assert.ok(promoted);
  }
  try {
    assert.equal((await post(path("export", "demo-cedar"))).status(), 404);
    assert.equal((await post(path("purge", "demo-cedar"))).status(), 404);
    assert.equal((await page.request.post(path("export"), { headers: { Origin: "http://localhost:3001" } })).status(), 404);
    await page.goto(origin + "/?firm=" + firm + "&view=reports");
    const exportButton = page.getByRole("button", { name: "Download synthetic firm export" });
    for (const theme of ["dark", "light"]) {
      await page.getByRole("combobox", { name: "Appearance" }).selectOption(theme);
      await page.waitForFunction(value => document.documentElement.dataset.appearance === value, theme);
      assert.equal((await new AxeBuilder({ page }).analyze()).violations.length, 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    const response = await post(path("export"));
    assert.equal(response.status(), 200);
    assert.equal(response.headers()["cache-control"], "no-store");
    const download = page.waitForEvent("download");
    await exportButton.click();
    const file = await download;
    assert.equal(file.suggestedFilename(), "eevora-synthetic-firm.json");
    const data = JSON.parse(await readFile(await file.path(), "utf8"));
    assert.equal(data.firmId, firm);
    assert.equal(data.schemaVersion, 1);
    assert.equal(JSON.stringify(data).includes("contact_email"), false);
    await page.getByRole("button", { name: "Remove expired synthetic links" }).click();
    await page.getByRole("status").filter({ hasText: /^Expired links removed: \d+$/ }).waitFor();
  } finally {
    if (promoted) await db.query("UPDATE memberships SET role=$3 WHERE firm_id=$1 AND user_id=$2 AND role='owner'", [firm, actor, role]);
  }
  console.log("Synthetic Reports export, retention and authorization passed");
} finally {
  await browser?.close();
  await db.end();
}
