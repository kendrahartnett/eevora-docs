import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";

const origin = "http://127.0.0.1:3001";
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [1440, 834, 390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(origin);
    const scan = async label => {
      const result = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
      assert.deepEqual(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(n => n.target) })), [], label);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + " reflow");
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
    await request.getByRole("button", { name: "Issue request locally" }).click();
    await request.getByText("issued · Email off", { exact: true }).waitFor();
    await request.getByLabel("Receipt method").fill("Synthetic in-person handoff");
    await request.getByRole("button", { name: "Record receipt" }).click();
    await request.getByRole("button", { name: "Accept document" }).waitFor();
    await page.goto(route("review"));
    await page.getByRole("link", { name: `Synthetic W-2 · ${client} · 2026` }).click();
    await request.getByRole("button", { name: "Accept document" }).click();
    await request.getByText("Synthetic W-2 · Accepted", { exact: true }).waitFor();
    await page.goto(route("review"));
    assert.equal(await page.getByRole("link", { name: `Synthetic W-2 · ${client} · 2026` }).count(), 0);
    for (const view of ["clients", "engagements", "requests", "review", "overview"]) {
      await page.goto(route(view));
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
