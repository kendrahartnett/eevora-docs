import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [1440, 834, 390, 320]) {
    for (const colorScheme of ["dark", "light"]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme, reducedMotion: "reduce" });
      try {
        const page = await context.newPage();
        await page.goto("http://127.0.0.1:3000/auth/login?prompt=login");
        await page.getByRole("textbox", { name: /email address/i }).waitFor();
        for (const field of [page.getByRole("textbox", { name: /email address/i }), page.locator('input[type="password"]')]) {
          let focused = await field.evaluate(el => el === document.activeElement);
          for (let step = 0; !focused && step < 12; step++) {
            await page.keyboard.press("Tab");
            focused = await field.evaluate(el => el === document.activeElement);
          }
          assert.ok(focused, "Hosted sign-in field must be keyboard reachable");
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const result = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
        const violations = result.violations.map(({id, nodes}) => ({id, targets: nodes.map(node => node.target)}));
        console.log(JSON.stringify({width, colorScheme, violations}));
        if (violations.length) process.exitCode = 1;
      } finally { await context.close(); }
    }
  }
} finally { await browser.close(); }
