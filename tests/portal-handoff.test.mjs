import assert from "node:assert/strict";
import test from "node:test";
import { syntheticPortalUrl } from "../app/portal-handoff.ts";

test("the hosted portal URL is available only to the configured checklist firm", () => {
  const url = "https://www.dropbox.com/request/synthetic-fixture";
  assert.equal(syntheticPortalUrl(url, "firm-a", "firm-a"), url);
  assert.equal(syntheticPortalUrl(url, "firm-b", "firm-a"), null);
  assert.equal(syntheticPortalUrl(url, "firm-a", undefined), null);
  assert.equal(syntheticPortalUrl(url + "?token=fixture", "firm-a", "firm-a"), null);
});
