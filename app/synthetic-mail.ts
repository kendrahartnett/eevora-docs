import { sql } from "drizzle-orm";
import type { withStaffFirm } from "./staff-db";
import { can, type Role } from "./permissions.ts";

type Tx = Parameters<Parameters<typeof withStaffFirm>[2]>[0];

export async function runMailCommand(tx: Tx, firm: string, actor: string, command: string, id: string,
  options: { subject?: string; body?: string; now?: Date } = {}) {
  const now = (options.now ?? new Date()).toISOString();
  const member = (await tx.execute<{ role: Role }>(sql`SELECT role FROM memberships WHERE firm_id=${firm} AND user_id=${actor} AND active`)).rows[0];
  if (!member) return false;
  const privileged = can(member.role, "approveEmail");
  if (["approve","dispatch","pause","resume","review","automatic","publish"].includes(command) && !privileged) return false;
  if (command === "automatic" && !can(member.role,"enableAutomatic")) return false;
  await tx.execute(sql`INSERT INTO synthetic_mail_settings(firm_id) VALUES (${firm}) ON CONFLICT DO NOTHING`);
  const [settings] = (await tx.execute<{mode:string; paused:boolean; timezone:string}>(sql`SELECT mode,paused,timezone FROM synthetic_mail_settings WHERE firm_id=${firm} FOR UPDATE`)).rows;
  if (command === "publish") {
    if (!options.subject || options.subject.length > 120 || !options.body || options.body.length > 2000) return false;
    await tx.execute(sql`INSERT INTO synthetic_email_templates(firm_id,version,subject,body)
      SELECT ${firm},coalesce(max(version),0)+1,${options.subject},${options.body} FROM synthetic_email_templates WHERE firm_id=${firm}`);
    return true;
  }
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
    SELECT i.id,r.issued_at FROM request_items i JOIN requests r ON (i.firm_id,i.request_id)=(r.firm_id,r.id)
    JOIN engagements e ON (r.firm_id,r.engagement_id)=(e.firm_id,e.id)
    JOIN clients c ON (e.firm_id,e.client_id)=(c.firm_id,c.id)
    WHERE i.firm_id=${firm} AND i.status='requested' AND r.status='issued' AND c.status='active'
    AND c.contact_allowed AND c.synthetic_contact_verified AND c.contact_email LIKE '%@example.invalid'
    AND NOT c.reminders_paused AND NOT r.reminders_paused
  `;
  if (command === "plan") {
    if (settings.paused) return false;
    await tx.execute(sql`INSERT INTO synthetic_email_templates(firm_id,version,subject,body)
      VALUES (${firm},1,'Document reminder','Please review your outstanding checklist.') ON CONFLICT DO NOTHING`);
    await tx.execute(sql`INSERT INTO synthetic_mail(firm_id,item_id,state,stage,due_at,template_version)
      SELECT ${firm},id,${settings.mode === "automatic" ? "scheduled" : "draft"},cadence.stage,
        issued_at + cadence.delay, (SELECT max(version) FROM synthetic_email_templates WHERE firm_id=${firm})
      FROM (${eligible}) candidates CROSS JOIN (VALUES (1,interval '0 days'),(2,interval '7 days'),(3,interval '14 days')) cadence(stage,delay)
      WHERE issued_at IS NOT NULL AND issued_at + cadence.delay <= ${now}::timestamptz
      AND NOT EXISTS (SELECT 1 FROM synthetic_mail previous WHERE previous.firm_id=${firm} AND previous.item_id=candidates.id
        AND previous.state IN ('draft','approved','scheduled'))
      AND cadence.stage=(SELECT coalesce(max(previous.stage),0)+1 FROM synthetic_mail previous WHERE previous.firm_id=${firm} AND previous.item_id=candidates.id)
      ON CONFLICT (firm_id,item_id,stage) DO NOTHING`);
    return true;
  }
  if (command === "approve") return Boolean((await tx.execute(sql`UPDATE synthetic_mail SET state='approved',approved_by=${actor}
    WHERE firm_id=${firm} AND id=${id} AND state='draft'`)).rowCount);
  if (command === "dispatch") {
    if (settings.paused) return false;
    const [window] = (await tx.execute<{ open:boolean }>(sql`SELECT extract(isodow FROM local_time) < 6
      AND local_time::time >= time '09:00' AND local_time::time < time '17:00' AS open
      FROM (SELECT ${now}::timestamptz AT TIME ZONE ${settings.timezone} AS local_time) clock`)).rows;
    if (!window.open) return false;
    await tx.execute(sql`${eligible} FOR UPDATE OF r,c,i`);
    await tx.execute(sql`WITH changed AS (UPDATE synthetic_mail SET state='suppressed'
      WHERE firm_id=${firm} AND state IN ('approved','scheduled')
      AND (template_version IS NULL OR item_id NOT IN (SELECT id FROM (${eligible}) candidates)) RETURNING firm_id,id)
      INSERT INTO synthetic_delivery_events(firm_id,message_id,event) SELECT firm_id,id,'simulated_suppressed' FROM changed`);
    await tx.execute(sql`WITH changed AS (UPDATE synthetic_mail SET state='simulated',simulated_at=${now}
      WHERE firm_id=${firm} AND due_at<=${now} AND template_version IS NOT NULL AND item_id IN (SELECT id FROM (${eligible}) candidates)
      AND (state='approved' OR (state='scheduled' AND ${settings.mode}='automatic')) RETURNING firm_id,id)
      INSERT INTO synthetic_delivery_events(firm_id,message_id,event) SELECT firm_id,id,'simulated_delivered' FROM changed`);
    return true;
  }
  return false;
}
