import { sql } from "drizzle-orm";
import { hostedPreview } from "./preview-config.ts";
import type { withStaffFirm } from "./staff-db";

type Transaction = Parameters<Parameters<typeof withStaffFirm>[2]>[0];

export async function saveClient(tx: Transaction, firm: string, input: {
  id?: string;
  name: string;
  relationship: string;
  email: string;
  allowed: boolean;
}) {
  const { id, name, relationship, email, allowed } = input;
  if (!name || name.length > 120 || !["current", "previous", "prospective"].includes(relationship)) return false;
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return false;
  if (hostedPreview() && email && !email.endsWith("@example.invalid")) return false;
  if (id) {
    const result = await tx.execute(sql`UPDATE clients SET display_name=${name},relationship=${relationship},
      contact_email=${email || null},contact_allowed=${!!email && allowed},synthetic_contact_verified=${email.endsWith("@example.invalid")},updated_at=now()
      WHERE firm_id=${firm} AND id=${id}`);
    return Boolean(result.rowCount);
  }
  await tx.execute(sql`INSERT INTO clients (firm_id,display_name,relationship,contact_email,contact_allowed,synthetic_contact_verified)
    VALUES (${firm},${name},${relationship},${email || null},${!!email && allowed},${email.endsWith("@example.invalid")})`);
  return true;
}

export async function setClientLifecycle(tx: Transaction, firm: string, id: string, active: boolean) {
  return Boolean((await tx.execute(sql`UPDATE clients SET status=${active ? "active" : "archived"},
    archived_at=CASE WHEN ${active} THEN NULL ELSE now() END, updated_at=now()
    WHERE firm_id=${firm} AND id=${id} AND status<>${active ? "active" : "archived"}`)).rowCount);
}

export async function setReminderPause(tx: Transaction, firm: string, scope: "client" | "request", id: string, paused: boolean) {
  const table = scope === "client" ? sql.identifier("clients") : sql.identifier("requests");
  return Boolean((await tx.execute(sql`UPDATE ${table} SET reminders_paused=${paused}, updated_at=now()
    WHERE firm_id=${firm} AND id=${id}`)).rowCount);
}
