import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createConnection } from "node:net";
import { isAbsolute, join } from "node:path";

type Verdict = "clean" | "infected" | "scanner_unavailable";
const maxFixtureBytes = 4096;

export async function scanWithHostedClamd(bytes: Buffer): Promise<Verdict> {
  const endpoint = process.env.EEVORA_SYNTHETIC_SCANNER_URL;
  const secret = process.env.EEVORA_SYNTHETIC_SCANNER_SECRET;
  if (!endpoint || !secret || bytes.length === 0 || bytes.length > maxFixtureBytes) return "scanner_unavailable";
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return "scanner_unavailable";
    const response = await fetch(url, {
      method: "POST",
      body: new Uint8Array(bytes),
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/octet-stream" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return "scanner_unavailable";
    const result: unknown = await response.json();
    return result === "clean" || result === "infected" ? result : "scanner_unavailable";
  } catch {
    return "scanner_unavailable";
  }
}

// Local synthetic storage. The caller supplies an absolute directory outside the served web root.
export async function quarantineSyntheticDocument(
  root: string,
  bytes: Buffer,
  scan: (bytes: Buffer) => Promise<Verdict>,
) {
  if (!isAbsolute(root) || bytes.length === 0 || bytes.length > maxFixtureBytes) {
    throw new Error("Invalid synthetic quarantine input");
  }
  const id = randomUUID();
  const directory = join(root, id);
  await mkdir(root, { recursive: true, mode: 0o700 });
  await mkdir(directory, { mode: 0o700 });
  const path = join(directory, "content");
  await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
  const verdict = await scan(await readFile(path)).catch(() => "scanner_unavailable" as const);
  await writeFile(join(directory, "verdict"), verdict, { flag: "wx", mode: 0o600 });
  return { id, verdict };
}

// clamd TCP is unauthenticated. Bind it to loopback for this local adapter.
export function scanWithLocalClamd(bytes: Buffer, port = 3310): Promise<Verdict> {
  if (bytes.length === 0 || bytes.length > maxFixtureBytes) return Promise.resolve("scanner_unavailable");
  return new Promise(resolve => {
    const socket = createConnection({ host: "127.0.0.1", port });
    const timeout = setTimeout(() => finish("scanner_unavailable"), 5000);
    let response = "";
    function finish(verdict: Verdict) {
      clearTimeout(timeout);
      socket.destroy();
      resolve(verdict);
    }
    socket.once("connect", () => {
      const size = Buffer.alloc(4);
      size.writeUInt32BE(bytes.length);
      socket.write(Buffer.concat([Buffer.from("zINSTREAM\0"), size, bytes, Buffer.alloc(4)]));
    });
    socket.on("data", chunk => {
      response += chunk.toString("utf8");
      if (response.length > 1024) return finish("scanner_unavailable");
      if (!response.endsWith("\0")) return;
      if (response === "stream: OK\0") return finish("clean");
      if (/^stream: [^\r\n\0]+ FOUND\0$/.test(response)) return finish("infected");
      finish("scanner_unavailable");
    });
    socket.once("error", () => finish("scanner_unavailable"));
    socket.once("end", () => finish("scanner_unavailable"));
  });
}
