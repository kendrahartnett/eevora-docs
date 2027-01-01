import assert from "node:assert/strict";
import { scanWithHostedClamd } from "../app/document-quarantine.ts";

// Deliberately opt-in: never run as part of the ordinary unit suite.
if (!process.env.EEVORA_SYNTHETIC_SCANNER_URL || !process.env.EEVORA_SYNTHETIC_SCANNER_SECRET) {
  throw new Error("Set scanner URL and secret in the process secret environment first");
}
assert.equal(await scanWithHostedClamd(Buffer.from("EEVORADOCS SYNTHETIC DOCUMENT\n")), "clean");
// Standard harmless EICAR antivirus test string, constructed only in memory.
const eicar = ["X5O!P%@AP[4", "\\PZX54(P^)7CC)7}$", "EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"].join("");
assert.equal(await scanWithHostedClamd(Buffer.from(eicar)), "infected");
const saved = process.env.EEVORA_SYNTHETIC_SCANNER_SECRET;
try {
  process.env.EEVORA_SYNTHETIC_SCANNER_SECRET = "invalid-synthetic-credential";
  assert.equal(await scanWithHostedClamd(Buffer.from("synthetic")), "scanner_unavailable");
} finally { process.env.EEVORA_SYNTHETIC_SCANNER_SECRET = saved; }
console.log("Hosted scanner: benign clean, EICAR infected, invalid credential blocked.");
