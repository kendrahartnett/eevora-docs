import { sql } from "drizzle-orm";
import { runMailCommand } from "./synthetic-mail.ts";
import { runDueCampaigns } from "./campaigns.ts";
import type { withStaffFirm } from "./staff-db.ts";

export const syntheticWorker = "synthetic-mail-worker";
type Tx = Parameters<Parameters<typeof withStaffFirm>[2]>[0];

export async function runSyntheticMailCycle(tx: Tx, firm: string, actor: string) {
  const lock = await tx.execute<{ acquired: boolean }>(sql`
    SELECT pg_try_advisory_xact_lock(hashtext('synthetic-mail-cycle'), hashtext(${firm})) AS acquired`);
  if (!lock.rows[0]?.acquired) return false;
  await runMailCommand(tx, firm, actor, "plan", "");
  await runMailCommand(tx, firm, actor, "dispatch", "");
  await runDueCampaigns(tx, firm);
  return true;
}
