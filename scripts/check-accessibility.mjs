import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";

const origin = "http://127.0.0.1:3001";
const zoom = process.argv.includes("--zoom") ? 2 : 1;
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of zoom === 2 ? [1440, 834, 640] : [1440, 834, 390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    if (zoom === 2) await context.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.zoom = "2"; });
    });
    await page.goto(origin);
    const scan = async label => {
      const result = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
      assert.deepEqual(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(n => n.target) })), [], label);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + " reflow");
      if (zoom === 2) assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).zoom), "2");
      console.log(label + " passed");
    };
    await scan(`Synthetic sign-in ${width}px`);
    await page.getByRole("button", { name: "Northline Accounting" }).click();
    await page.getByRole("heading", { name: "Overview" }).waitFor();
    await page.reload();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Skip to content");
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "workspace-content");
    for (const theme of ["dark", "light"]) {
      await page.getByRole("combobox", { name: "Appearance" }).selectOption(theme);
      await page.waitForFunction(value => document.documentElement.dataset.appearance === value, theme);
      await scan(`Overview ${theme} ${width}px`);
      await page.reload();
      await page.waitForFunction(value => document.documentElement.dataset.appearance === value, theme);
    }
    const client = "Synthetic browser " + randomUUID();
    const route = view => origin + "/?firm=demo-northline&view=" + view;
    await page.goto(route("clients"));
    await page.getByLabel("Display name").fill(client);
    await page.getByRole("textbox", { name: "Contact email" }).fill(`${randomUUID()}@example.invalid`);
    await page.getByRole("button", { name: "Add client" }).click();
    await page.getByText(client + " · active", { exact: true }).waitFor();
    await page.getByRole("searchbox", { name: "Search clients" }).fill(client);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("link", { name: client, exact: true }).click();
    await page.getByRole("heading", { name: client }).waitFor();
    await page.getByRole("button", { name: "Pause client reminders" }).click();
    await page.getByRole("button", { name: "Resume client reminders" }).click();
    await page.getByRole("button", { name: "Archive client" }).click();
    await page.getByRole("button", { name: "Reopen client" }).click();
    await page.getByRole("button", { name: "Archive client" }).waitFor();
    await page.getByText(/Client reopened/).waitFor();
    await page.goto(route("engagements"));
    await page.locator('select[name="client"]').selectOption({ label: client });
    await page.getByLabel("Tax year").fill("2026");
    await page.getByRole("button", { name: "Create engagement" }).click();
    await page.getByText(client + " · 2026 · tax · draft", { exact: true }).waitFor();
    await page.goto(route("requests"));
    await page.locator('select[name="engagement"]').selectOption({ label: client + " · 2026 · tax" });
    await page.getByRole("button", { name: "Create draft request" }).click();
    const request = page.locator("section").filter({ has: page.getByRole("heading", { name: client + " · 2026" }) });
    await request.getByLabel("Document needed").fill("Synthetic W-2");
    await request.getByRole("button", { name: "Add checklist item" }).click();
    await request.getByText("Synthetic W-2", { exact: true }).waitFor();
    await request.getByLabel("Document needed").fill("Synthetic worksheet");
    await request.getByRole("button", { name: "Add checklist item" }).click();
    await request.getByText("Synthetic worksheet", { exact: true }).waitFor();
    await request.getByRole("button", { name: "Issue request locally" }).click();
    await request.getByText("issued · Email off", { exact: true }).waitFor();
    await request.getByRole("button", { name: "Create 30-minute synthetic checklist link" }).click();
    const href = await request.getByRole("link", { name: "Open synthetic checklist" }).getAttribute("href");
    await request.getByRole("status").filter({ hasText: "Checklist link ready." }).waitFor();
    assert.ok(href);
    const guest = await browser.newContext({ viewport: { width, height: 900 } });
    try {
      const checklist = await guest.newPage();
      const response = await checklist.goto(new URL(href, origin).href);
      assert.equal(response.status(), 200);
      assert.equal(response.headers()["cache-control"], "no-store");
      assert.equal(response.headers()["referrer-policy"], "no-referrer");
      await checklist.getByRole("heading", { name: "Document checklist" }).waitFor();
      await checklist.getByText("Synthetic W-2 · requested", { exact: true }).waitFor();
      const portalLink = checklist.getByRole("link", { name: /Rehearse external portal handoff/ });
      assert.equal(await portalLink.getAttribute("href"), "/synthetic-portal");
      assert.equal(await portalLink.getAttribute("rel"), "noopener noreferrer");
      const portal = await guest.newPage();
      assert.equal((await portal.goto(origin + "/synthetic-portal")).status(), 200);
      await portal.getByRole("heading", { name: "External portal rehearsal" }).waitFor();
      assert.equal(await portal.locator("form, input").count(), 0);
      await portal.close();
      assert.ok(await checklist.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Guest checklist reflow");
      assert.equal((await new AxeBuilder({ page: checklist }).analyze()).violations.length, 0);
      const itemSelect = checklist.getByLabel("Requested document");
      const unusedItem = await itemSelect.selectOption({ label: "Synthetic worksheet" });
      await itemSelect.selectOption({ label: "Synthetic W-2" });
      await checklist.getByLabel("Synthetic file").setInputFiles({
        name: "test.txt", mimeType: "text/plain", buffer: Buffer.from("EEVORADOCS SYNTHETIC DOCUMENT\n"),
      });
      const submission = checklist.waitForResponse(result => result.request().method() === "POST");
      await checklist.getByRole("button", { name: "Submit synthetic file" }).click();
      const receipt = await submission;
      assert.equal(receipt.status(), 303, receipt.status() === 303 ? undefined : await receipt.text());
      await checklist.getByRole("status").filter({hasText:"Submission received"}).waitFor();
      await checklist.getByText("Synthetic W-2 · received", { exact: true }).waitFor();
      const secondGuest = await browser.newContext();
      try {
        const sharedLink = new URL(href, origin).href;
        assert.equal((await secondGuest.request.get(sharedLink)).status(), 200);
        const revoked = page.waitForResponse(response => response.request().method() === "POST" && response.url().startsWith(origin + "/?"));
        await request.getByRole("button", { name: "Revoke checklist links" }).click();
        assert.equal((await revoked).status(), 200);
        assert.equal((await checklist.reload()).status(), 404);
        await checklist.getByRole("heading", { name: "Checklist unavailable" }).waitFor();
        assert.equal((await secondGuest.request.get(sharedLink)).status(), 404);
        assert.equal((await secondGuest.request.post(sharedLink, {
          headers: { Origin: origin },
          multipart: {
            item: unusedItem[0],
            file: { name: "test.txt", mimeType: "text/plain", buffer: Buffer.from("EEVORADOCS SYNTHETIC DOCUMENT\n") },
          },
        })).status(), 404);
      } finally {
        await secondGuest.close();
      }
    } finally {
      await guest.close();
    }
    await page.goto(route("review"));
    await page.getByRole("listitem").filter({ hasText: `Synthetic W-2 · ${client} · 2026 · Received` }).waitFor();
    await page.getByRole("link", { name: `Synthetic W-2 · ${client} · 2026` }).click();
    await request.getByRole("button", { name: "Accept document" }).click();
    await request.getByRole("listitem").filter({ hasText: /^Synthetic W-2\s+· Accepted/ }).waitFor();
    await page.goto(route("review"));
    assert.equal(await page.getByRole("link", { name: `Synthetic W-2 · ${client} · 2026` }).count(), 0);
    await page.goto(route("requests"));
    await request.getByRole("listitem").filter({ hasText: /^Synthetic worksheet/ })
      .getByRole("button", { name: "Record confirmed portal receipt" }).click();
    await request.getByRole("listitem").filter({ hasText: /^Synthetic worksheet\s+· Received/ }).waitFor();
    for (const view of ["clients", "engagements", "requests", "review", "overview", "mail", "campaigns", "reports"]) {
      await page.goto(route(view));
      await page.waitForFunction(() => !!document.documentElement.dataset.appearance);
      for (const theme of ["dark", "light"]) {
        await page.getByRole("combobox", { name: "Appearance" }).selectOption(theme);
        await page.waitForFunction(value => document.documentElement.dataset.appearance === value, theme);
        await scan(`${view} ${theme} ${width}px`);
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}
