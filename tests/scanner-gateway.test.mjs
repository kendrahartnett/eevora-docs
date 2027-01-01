import assert from "node:assert/strict";
import test from "node:test";
import { createScannerServer } from "../scripts/synthetic-scanner.mjs";

test("scanner gateway authenticates, bounds input, and fails closed", async () => {
  const secret = "synthetic-test-secret-".repeat(3);
  let verdict = "clean";
  let scans = 0;
  const server = createScannerServer({ secret, scan: async () => { scans++; return verdict; } });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const headers = { Authorization: `Bearer ${secret}`, "Content-Type": "application/octet-stream" };
  const post = (body, extra = {}) => fetch(`${url}/scan`, { method: "POST", headers, body, ...extra });
  try {
    assert.equal((await fetch(`${url}/healthz`)).status, 200);
    assert.equal((await post("fixture", { headers: {} })).status, 404);
    assert.equal((await post("fixture", { headers: { ...headers, "Content-Type": "text/plain" } })).status, 415);
    assert.equal((await post(Buffer.alloc(4097))).status, 413);
    assert.equal((await post("")).status, 400);
    assert.equal(scans, 0);
    assert.equal(await (await post("synthetic")).json(), "clean");
    verdict = "infected";
    assert.equal(await (await post("synthetic")).json(), "infected");
    verdict = "unexpected";
    const unavailable = await post("synthetic");
    assert.equal(unavailable.status, 503);
    assert.equal(await unavailable.json(), "scanner_unavailable");
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
