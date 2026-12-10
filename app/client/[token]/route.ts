import pg from "pg";
import { hashLink } from "../../client-link";

const pool = new pg.Pool({ connectionString:"postgresql://eevora_link_reader@127.0.0.1:55432/eevora_synthetic",max:2 });
const headers = {"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'"};
const escape = (s: string) => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");

export async function GET(_request: Request, {params}: {params:Promise<{token:string}>}) {
  const {token} = await params;
  const rows = /^[A-Za-z0-9_-]{43}$/.test(token)
    ? (await pool.query<{label:string;status:string}>("SELECT * FROM public.read_synthetic_checklist($1)",[hashLink(token)])).rows : [];
  const body = rows.length
    ? "<h1>Document checklist</h1><p>Synthetic workspace</p><ul>"+rows.map(r=>"<li>"+escape(r.label)+" · "+escape(r.status.replaceAll("_"," "))+"</li>").join("")+"</ul>"
    : "<h1>Checklist unavailable</h1><p>This link may be invalid, revoked, or expired.</p>";
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Document checklist</title><main>'+body+'</main></html>',{status:rows.length?200:404,headers});
}
