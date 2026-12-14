import { timingSafeEqual } from "node:crypto";
import { hostedPreview } from "../../preview-config";
import { runSyntheticMailCycle, syntheticWorker } from "../../synthetic-mail-cycle";
import { discoverFirmIds, withStaffFirm } from "../../staff-db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const headers = { "Cache-Control": "no-store" };
  if (!hostedPreview() || !secret || expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return new Response(null, { status: 404, headers });
  }
  const firms = await discoverFirmIds(syntheticWorker);
  if (!firms.length) return new Response(null, { status: 503, headers });
  for (const firmId of firms) {
    if ((await withStaffFirm(syntheticWorker, firmId, tx => runSyntheticMailCycle(tx, firmId, syntheticWorker))) === null) {
      return new Response(null, { status: 503, headers });
    }
  }
  return Response.json({ simulation: true }, { headers });
}
