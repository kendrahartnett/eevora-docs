import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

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
    await context.close();
  }
} finally {
  await browser.close();
}
