import { sql } from "drizzle-orm";
import type { withStaffFirm } from "./staff-db";
import { can, type Role } from "./permissions.ts";

type Tx = Parameters<Parameters<typeof withStaffFirm>[2]>[0];

export async function runMailCommand(tx: Tx, firm: string, actor: string, command: string, id: string) {
  const member = (await tx.execute<{ role: Role }>(sql`SELECT role FROM memberships WHERE firm_id=${firm} AND user_id=${actor} AND active`)).rows[0];
  if (!member) return false;
  const privileged = can(member.role, "approveEmail");
  if (["approve","dispatch","pause","resume","review","automatic"].includes(command) && !privileged) return false;
  if (command === "automatic" && !can(member.role,"enableAutomatic")) return false;
  await tx.execute(sql`INSERT INTO synthetic_mail_settings(firm_id) VALUES (${firm}) ON CONFLICT DO NOTHING`);
  const [settings] = (await tx.execute<{mode:string; paused:boolean}>(sql`SELECT mode,paused FROM synthetic_mail_settings WHERE firm_id=${firm} FOR UPDATE`)).rows;
  if (command === "pause" || command === "resume") {
    await tx.execute(sql`UPDATE synthetic_mail_settings SET paused=${command === "pause"} WHERE firm_id=${firm}`);
    return true;
  }
  if (command === "review" || command === "automatic") {
    await tx.execute(sql`UPDATE synthetic_mail_settings SET mode=${command} WHERE firm_id=${firm}`);
    if (command === "review") await tx.execute(sql`UPDATE synthetic_mail SET state='draft' WHERE firm_id=${firm} AND state='scheduled'`);
    return true;
  }
  const eligible = sql`
    SELECT i.id FROM request_items i JOIN requests r ON (i.firm_id,i.request_id)=(r.firm_id,r.id)
    JOIN engagements e ON (r.firm_id,r.engagement_id)=(e.firm_id,e.id)
    JOIN clients c ON (e.firm_id,e.client_id)=(c.firm_id,c.id)
    WHERE i.firm_id=${firm} AND i.status='requested' AND r.status='issued' AND c.status='active'
    AND c.contact_allowed AND c.synthetic_contact_verified AND c.contact_email LIKE '%@example.invalid'
    AND NOT c.reminders_paused AND NOT r.reminders_paused
  `;
  if (command === "plan") {
    if (settings.paused) return false;
    await tx.execute(sql`INSERT INTO synthetic_mail(firm_id,item_id,state)
      SELECT ${firm},id,${settings.mode === "automatic" ? "scheduled" : "draft"} FROM (${eligible}) candidates
      ON CONFLICT (firm_id,item_id) DO NOTHING`);
    return true;
  }
  if (command === "approve") return Boolean((await tx.execute(sql`UPDATE synthetic_mail SET state='approved',approved_by=${actor}
    WHERE firm_id=${firm} AND id=${id} AND state='draft'`)).rowCount);
  if (command === "dispatch") {
    if (settings.paused) return false;
    await tx.execute(sql`${eligible} FOR UPDATE OF r,c,i`);
    await tx.execute(sql`UPDATE synthetic_mail SET state='suppressed'
      WHERE firm_id=${firm} AND state IN ('approved','scheduled') AND item_id NOT IN (${eligible})`);
    await tx.execute(sql`UPDATE synthetic_mail SET state='simulated',simulated_at=now()
      WHERE firm_id=${firm} AND due_at<=now() AND item_id IN (${eligible})
      AND (state='approved' OR (state='scheduled' AND ${settings.mode}='automatic'))`);
    return true;
  }
  return false;
}
