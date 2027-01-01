import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { quarantineSyntheticDocument, scanWithLocalClamd } from "../app/document-quarantine.ts";

test("stores synthetic bytes under opaque keys and records fail-closed scan outcomes", async () => {
  const root = await mkdtemp(join(tmpdir(), "eevora-quarantine-"));
  const fixture = Buffer.from("Synthetic document");
  try {
    const clean = await quarantineSyntheticDocument(root, fixture, async bytes => {
      assert.deepEqual(bytes, fixture);
      return "clean";
    });
    const infected = await quarantineSyntheticDocument(root, fixture, async () => "infected");
    const unavailable = await quarantineSyntheticDocument(root, fixture, async () => { throw Error("offline"); });
    assert.equal(new Set([clean.id, infected.id, unavailable.id]).size, 3);
    assert.deepEqual(await readFile(join(root, clean.id, "content")), fixture);
    assert.equal(await readFile(join(root, clean.id, "verdict"), "utf8"), "clean");
    assert.equal(await readFile(join(root, infected.id, "verdict"), "utf8"), "infected");
    assert.equal(await readFile(join(root, unavailable.id, "verdict"), "utf8"), "scanner_unavailable");
    await assert.rejects(quarantineSyntheticDocument(root, Buffer.alloc(4097), async () => "clean"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("clamd adapter streams the fixture and rejects unexpected scanner responses", async () => {
  const fixture = Buffer.from("Synthetic document");
  const expectedFrame = Buffer.concat([Buffer.from("zINSTREAM\0"), Buffer.from([0, 0, 0, fixture.length]), fixture, Buffer.alloc(4)]);
  const responses = ["stream: OK\0", "stream: Synthetic.Test FOUND\0", "stream: unavailable ERROR\0", "other: OK\0"];
  const frames = [];
  const server = createServer(socket => {
    let frame = Buffer.alloc(0);
    socket.on("data", bytes => {
      frame = Buffer.concat([frame, bytes]);
      if (frame.length < expectedFrame.length) return;
      frames.push(frame);
      socket.end(responses.shift());
    });
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    assert.equal(await scanWithLocalClamd(fixture, port), "clean");
    assert.equal(await scanWithLocalClamd(fixture, port), "infected");
    assert.equal(await scanWithLocalClamd(fixture, port), "scanner_unavailable");
    assert.equal(await scanWithLocalClamd(fixture, port), "scanner_unavailable");
    assert.deepEqual(frames, Array(4).fill(expectedFrame));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
  assert.equal(await scanWithLocalClamd(fixture, port), "scanner_unavailable");
});
