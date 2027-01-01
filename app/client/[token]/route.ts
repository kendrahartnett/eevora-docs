import pg from "pg";
import { hashLink } from "../../client-link";
import { hostedPreview, previewDatabaseUrl } from "../../preview-config";
import { syntheticPortalUrl } from "../../portal-handoff";
import { mfaClaim, staffAuth } from "../../auth0";
import { scanWithHostedClamd } from "../../document-quarantine";

let pool: pg.Pool | undefined;
function linkPool() {
  return pool ??= new pg.Pool({
    connectionString: hostedPreview() ? previewDatabaseUrl(process.env.EEVORA_LINK_DATABASE_URL, "eevora_link_reader", true)
      : "postgresql://eevora_link_reader@127.0.0.1:55432/eevora_synthetic",
    max: 2, connectionTimeoutMillis: 8000,
  });
}
const headers = {"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'; form-action 'self'; style-src 'self'"};
const escape = (s: string) => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const escapeAttribute = (s: string) => escape(s).replaceAll('"',"&quot;");
const validToken = /^[A-Za-z0-9_-]{43}$/;
const fixture = "EEVORADOCS SYNTHETIC DOCUMENT\n";
const hostedUploads = () => hostedPreview() && process.env.EEVORA_SYNTHETIC_PORTAL_UPLOADS === "1";
const privateStorage = () => hostedUploads() && process.env.EEVORA_PRIVATE_SYNTHETIC_STORAGE === "1";

async function storeAndScanFixture(tokenHash: string, item: string, subject: string, bytes: Buffer) {
  const db = await linkPool().connect();
  let discardConnection = false;
  let committed = false;
  try {
    await db.query("BEGIN");
    const staged = await db.query<{ok:boolean}>(
      "SELECT public.stage_private_synthetic_document($1,$2,$3,$4) AS ok", [tokenHash, item, subject, bytes]);
    if (!staged.rows[0]?.ok) return "denied";
    const verdict = await scanWithHostedClamd(bytes);
    if (verdict !== "clean") return verdict;
    const receipt = await db.query<{received:boolean}>(
      "SELECT public.record_authenticated_synthetic_submission($1,$2,$3) AS received", [tokenHash, item, subject]);
    if (!receipt.rows[0]?.received) return "denied";
    await db.query("COMMIT");
    committed = true;
    return "received";
  } finally {
    try { if (!committed) await db.query("ROLLBACK"); }
    catch { discardConnection = true; }
    db.release(discardConnection);
  }
}

async function clientSubject() {
  const session = await staffAuth()?.getSession();
  if (!session) return undefined;
  return session.user[mfaClaim] === true && typeof session.user.sub === "string" ? session.user.sub : null;
}

function page(body: string, status: number) {
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Document checklist | EevoraDocs</title><link rel="stylesheet" href="/client-checklist.css"><main><div class="brand">EevoraDocs</div>'+body+'</main></html>',{status,headers});
}

export async function GET(request: Request, {params}: {params:Promise<{token:string}>}) {
  const {token} = await params;
  const hosted = hostedPreview();
  let subject: string | null | undefined;
  if (hosted && validToken.test(token)) {
    subject = await clientSubject();
    if (subject === undefined) {
      const returnTo = encodeURIComponent(`/client/${token}`);
      return page(`<h1>Sign in to your checklist</h1><p>Use your synthetic client account.</p><a href="/auth/login?returnTo=${returnTo}">Sign in to EevoraDocs</a>`, 401);
    }
  }
  type ChecklistRow = { label: string; status: string; firm_id: string; client_id: string };
  const rows = !validToken.test(token) ? [] : hosted
    ? subject
      ? (await linkPool().query<ChecklistRow>("SELECT * FROM public.read_authenticated_synthetic_checklist($1,$2)", [hashLink(token), subject])).rows
      : []
    : (await linkPool().query<ChecklistRow>("SELECT * FROM public.read_synthetic_checklist_with_client_scope($1)", [hashLink(token)])).rows;
  const body = rows.length
    ? "<h1>Document checklist</h1><p>Synthetic workspace</p><ul>"+rows.map(r=>"<li>"+escape(r.label)+" · "+escape(r.status.replaceAll("_"," "))+"</li>").join("")+"</ul>"
    : "<h1>Checklist unavailable</h1><p>This link may be invalid, revoked, or expired.</p>";
  if (!rows.length) return page(body,404);
  const portal = hostedPreview()
    ? syntheticPortalUrl(
      process.env.EEVORA_SYNTHETIC_PORTAL_URL, rows[0].firm_id, process.env.EEVORA_SYNTHETIC_PORTAL_FIRM_ID,
      rows[0].client_id, process.env.EEVORA_SYNTHETIC_PORTAL_CLIENT_ID,
      process.env.EEVORA_SYNTHETIC_PORTAL_CLIENT_DESTINATIONS,
    )
    : null;
  const handoff = portal || hostedPreview() || process.env.NODE_ENV === "development"
    ? '<section><h2>Where to submit documents</h2><p>Train with synthetic documents only. Your checklist status changes after staff records a receipt.</p>' +
      '<a target="_blank" rel="noopener noreferrer" href="' + escapeAttribute(portal ?? "/synthetic-portal") + '">' +
      (portal ? "Open synthetic document portal" : "Rehearse external portal handoff") + ' (opens in a new tab)</a></section>'
    : "";
  const signOut = hosted ? '<p><a href="/auth/logout">Sign out</a></p>' : "";
  if (hosted && !hostedUploads()) return page(body+"<p>This checklist is read-only.</p>"+handoff+signOut,200);
  const items = (await (hosted
    ? linkPool().query<{id:string;label:string}>("SELECT * FROM public.authenticated_synthetic_submission_items($1,$2)", [hashLink(token), subject])
    : linkPool().query<{id:string;label:string}>("SELECT * FROM public.synthetic_submission_items($1)", [hashLink(token)]))).rows;
  const receiptItem = new URL(request.url).searchParams.get("receipt");
  const confirmed = subject && privateStorage() && receiptItem &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(receiptItem) &&
    (await linkPool().query<{ confirmed: boolean }>(
      "SELECT public.verify_private_synthetic_receipt($1,$2,$3) AS confirmed",
      [hashLink(token), receiptItem, subject],
    )).rows[0]?.confirmed;
  const notice = confirmed ? '<p role="status">Submission received. Staff review is pending.</p>' : "";
  const storageNotice = privateStorage() ? "The fixture is scanned and stored privately if clean." : "File contents are discarded.";
  const form = items.length ? '<h2>Submit a synthetic document</h2><p>Use only the supplied test fixture. '+storageNotice+'</p>' +
    '<p><a download="eevora-synthetic.txt" href="data:text/plain,'+encodeURIComponent(fixture)+'">Download synthetic fixture</a></p>' +
    '<form method="post" enctype="multipart/form-data"><p><label>Requested document <select name="item" required>'+
    items.map(item=>'<option value="'+item.id+'">'+escape(item.label)+'</option>').join("")+
    '</select></label></p><p><label>Synthetic file <input type="file" name="file" accept=".txt" required></label></p><button>Submit synthetic file</button></form>' : "";
  return page(body+(hosted ? "" : handoff)+notice+form+signOut,200);
}

export async function POST(request: Request, {params}: {params:Promise<{token:string}>}) {
  const hosted = hostedPreview();
  if (hosted && !hostedUploads()) return page("<h1>Uploads are disabled in this preview</h1>",405);
  const {token} = await params;
  const unavailable = () => page("<h1>Submission unavailable</h1><p>Return to the checklist to check the link and document status.</p>",404);
  const origin = request.headers.get("origin");
  // A form submitted under no-referrer can have an opaque Origin.
  const sameOrigin = origin === new URL(request.url).origin ||
    (origin === "null" && request.headers.get("sec-fetch-site") === "same-origin");
  if (!validToken.test(token) || !sameOrigin) return unavailable();
  const subject = hosted ? await clientSubject() : null;
  if (hosted && !subject) return unavailable();
  const contentType = request.headers.get("content-type") ?? "";
  const upload = request.body?.getReader();
  if (!upload || !contentType.startsWith("multipart/form-data;")) return page("<h1>Choose the synthetic fixture</h1>",400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const {done,value} = await upload.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) { await upload.cancel(); return page("<h1>Synthetic submission is too large</h1>",413); }
      chunks.push(value);
    }
    const form = await new Response(Buffer.concat(chunks),{headers:{"Content-Type":contentType}}).formData().catch(() => null);
    if (!form) return page("<h1>Choose the supplied synthetic fixture</h1>",400);
    const item = form.get("item");
    const file = form.get("file");
    if (typeof item !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(item) ||
      !(file instanceof File) || file.size !== fixture.length || await file.text() !== fixture) {
      return page("<h1>Choose the supplied synthetic fixture</h1><p>Other files are not accepted.</p>",400);
    }
    if (subject && privateStorage()) {
      const result = await storeAndScanFixture(hashLink(token), item, subject, Buffer.from(await file.arrayBuffer()));
      if (result === "denied") return unavailable();
      if (result === "infected") return page("<h1>File rejected by the scanner</h1>",422);
      if (result === "scanner_unavailable") return page("<h1>Scanning temporarily unavailable</h1><p>Return to the checklist and try again later.</p>",503);
      return new Response(null, { status: 303, headers: { ...headers, Location: `/client/${token}?receipt=${item}` } });
    } else {
      const result = await (hosted
        ? linkPool().query<{received:boolean}>("SELECT public.record_authenticated_synthetic_submission($1,$2,$3) AS received", [hashLink(token), item, subject])
        : linkPool().query<{received:boolean}>("SELECT public.record_synthetic_submission($1,$2) AS received", [hashLink(token), item]));
      if (!result.rows[0]?.received) return unavailable();
    }
  } finally { upload.releaseLock(); }
  return new Response(null,{status:303,headers:{...headers,Location:`/client/${token}`}});
}
