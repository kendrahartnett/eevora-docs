import { timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { scanWithLocalClamd } from "../app/document-quarantine.ts";

export function createScannerServer({ secret, scan = scanWithLocalClamd } = {}) {
if (!secret || secret.length < 32) throw new Error("Configure a scanner secret of at least 32 characters");
const expected = Buffer.from(`Bearer ${secret}`);
let busy = false;
return createServer({ requestTimeout: 8000, headersTimeout: 8000, maxHeaderSize: 8192 }, async (request, response) => {
  request.setTimeout(8000, () => request.destroy());
  if (request.method === "GET" && request.url === "/healthz") {
    response.writeHead(200, { "Cache-Control": "no-store" }).end("alive");
    return;
  }
  const actual = Buffer.from(request.headers.authorization ?? "");
  if (request.method !== "POST" || request.url !== "/scan" ||
      actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    response.writeHead(404).end();
    return;
  }
  if (busy) { response.writeHead(503).end(); return; }
  if (request.headers["content-type"] !== "application/octet-stream") {
    response.writeHead(415).end(); return;
  }
  busy = true;
  let size = 0;
  const chunks = [];
  try {
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 4096) {
        response.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    if (!size) { response.writeHead(400).end(); return; }
    const result = await scan(Buffer.concat(chunks));
    const verdict = result === "clean" || result === "infected" ? result : "scanner_unavailable";
    response.writeHead(verdict === "scanner_unavailable" ? 503 : 200, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    }).end(JSON.stringify(verdict));
  } catch {
    response.destroy();
  } finally { busy = false; }
});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createScannerServer({ secret: process.env.EEVORA_SYNTHETIC_SCANNER_SECRET })
    .listen(Number(process.env.PORT ?? 3311), process.env.SCANNER_BIND_HOST ?? "127.0.0.1");
}
