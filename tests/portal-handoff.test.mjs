import assert from "node:assert/strict";
import test from "node:test";
import { syntheticPortalUrl } from "../app/portal-handoff.ts";

test("the hosted portal URL is available only to the configured checklist firm", () => {
  const url = "https://www.dropbox.com/request/synthetic-fixture";
  assert.equal(syntheticPortalUrl(url, "firm-a", "firm-a", "client-a", undefined), url);
  assert.equal(syntheticPortalUrl(url, "firm-a", "firm-a", "client-a", "client-a"), url);
  assert.equal(syntheticPortalUrl(url, "firm-a", "firm-a", "client-b", "client-a"), null);
  assert.equal(syntheticPortalUrl(url, "firm-b", "firm-a", "client-a", "client-a"), null);
  assert.equal(syntheticPortalUrl(url, "firm-a", undefined, "client-a", "client-a"), null);
  assert.equal(syntheticPortalUrl(url + "?token=fixture", "firm-a", "firm-a", "client-a", "client-a"), null);
});

test("same-firm clients get distinct destinations and unmapped clients get no external URL", () => {
  const urlA = "https://www.dropbox.com/request/synthetic-a";
  const urlB = "https://www.dropbox.com/request/synthetic-b";
  const mapping = JSON.stringify({ "client-a": urlA, "client-b": urlB });
  const resolve = (clientId, destinations = mapping) =>
    syntheticPortalUrl(urlA, "firm-a", "firm-a", clientId, undefined, destinations);
  assert.equal(resolve("client-a"), urlA);
  assert.equal(resolve("client-b"), urlB);
  assert.equal(resolve("client-c"), null);
  assert.equal(resolve("client-a", "{"), null);
  assert.equal(resolve("client-a", JSON.stringify({ "client-a": urlA, "client-b": urlA })), null);
});
