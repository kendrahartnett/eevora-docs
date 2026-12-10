import { sql } from "drizzle-orm";
import { withStaffFirm } from "../staff-db";
import { staffSubject } from "../staff-subject";

const privateHeaders = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export async function POST(request: Request) {
  const url = new URL(request.url);
  const firm = url.searchParams.get("firm");
  const action = url.searchParams.get("action");
  const unavailable = () => new Response("Operation unavailable.", { status: 404, headers: privateHeaders });

  if (process.env.NODE_ENV !== "development" || process.env.EEVORA_AUTH_MODE !== "demo" ||
    request.headers.get("origin") !== `${url.protocol}//${request.headers.get("host")}` ||
    !firm || !["export", "purge"].includes(action ?? "")) {
    return unavailable();
  }

  const subject = await staffSubject(firm);
  if (!subject) return unavailable();
  const result = await withStaffFirm(subject, firm, async tx => {
    const command = action === "export" ? sql`public.export_synthetic_firm(${firm})` : sql`public.purge_synthetic_links(${firm})`;
    return (await tx.execute<{ result: unknown }>(sql`SELECT ${command} AS result`)).rows[0]?.result;
  });
  if (result == null) return unavailable();
  if (action === "purge") {
    const destination = new URLSearchParams({ firm, view: "reports", purged: String(result) });
    return new Response(null, { status: 303, headers: { ...privateHeaders, Location: `/?${destination}` } });
  }
  return Response.json(result, {
    headers: { ...privateHeaders, "Content-Disposition": 'attachment; filename="eevora-synthetic-firm.json"' },
  });
}
