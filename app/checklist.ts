import { sql } from "drizzle-orm";
import type { withStaffFirm } from "./staff-db";
import { can, type Role } from "./permissions.ts";

export const labels = {
  missing: "Missing", requested: "Requested", received: "Received",
  accepted: "Accepted", needs_replacement: "Needs replacement", waived: "Waived",
} as const;
export type ItemStatus = keyof typeof labels;
export function routineReminderEligible(item: { status: ItemStatus }, request: { status: string; reminders_paused: boolean; client_paused: boolean; client_status: string }) {
  return item.status === "requested" && request.status === "issued" &&
    request.client_status === "active" && !request.reminders_paused && !request.client_paused;
}
export const nextStatuses: Record<ItemStatus, readonly ItemStatus[]> = {
  missing: ["received", "waived"],
  requested: ["received", "waived"],
  received: ["accepted", "needs_replacement", "waived"],
  accepted: ["needs_replacement", "waived"],
  needs_replacement: ["received", "waived"],
  waived: ["missing"],
};

type Transaction = Parameters<Parameters<typeof withStaffFirm>[2]>[0];

export async function issueRequest(tx: Transaction, firm: string, actor: string, request: string, version: number) {
  const locked = await tx.execute(sql`SELECT id FROM requests WHERE firm_id=${firm} AND id=${request}
    AND version=${version} AND status='draft' FOR UPDATE`);
  if (!locked.rows.length) return false;
  const items = await tx.execute(sql`SELECT 1 FROM request_items WHERE firm_id=${firm} AND request_id=${request} LIMIT 1`);
  if (!items.rows.length) return false;
  await tx.execute(sql`
    WITH changed AS (
      UPDATE request_items SET status='requested', version=version+1
      WHERE firm_id=${firm} AND request_id=${request} AND status='missing' RETURNING id
    ), events AS (
      INSERT INTO request_item_events (firm_id,item_id,actor_id,from_status,to_status,source)
      SELECT ${firm},id,${actor},'missing','requested','issue' FROM changed RETURNING firm_id,id
    )
    INSERT INTO checklist_recalculation_outbox (firm_id,event_id) SELECT firm_id,id FROM events
  `);
  await tx.execute(sql`UPDATE requests SET status='issued', issued_at=now(), updated_at=now(), version=version+1
    WHERE firm_id=${firm} AND id=${request}`);
  return true;
}

export async function canWaiveDocuments(tx: Transaction, firm: string, actor: string) {
  const [member] = (await tx.execute<{ role: Role; can_waive_documents: boolean }>(sql`SELECT role, can_waive_documents FROM memberships WHERE firm_id=${firm}
    AND user_id=${actor} AND active`)).rows;
  return !!member && can(member.role, "waive", member.can_waive_documents);
}

export async function changeItemStatus(tx: Transaction, firm: string, actor: string, item: string, version: number, target: string, reason: string) {
  const request = await tx.execute(sql`
    SELECT r.id FROM requests r JOIN request_items i ON (i.firm_id,i.request_id)=(r.firm_id,r.id)
    WHERE i.firm_id=${firm} AND i.id=${item} AND r.status IN ('draft','issued') FOR UPDATE OF r
  `);
  if (!request.rows.length) return false;
  const [current] = (await tx.execute<{ status: ItemStatus }>(sql`
    SELECT i.status FROM request_items i JOIN requests r ON (r.firm_id,r.id)=(i.firm_id,i.request_id)
    WHERE i.firm_id=${firm} AND i.id=${item} AND i.version=${version} AND r.status IN ('draft','issued')
    FOR UPDATE OF i
  `)).rows;
  if (!current || !nextStatuses[current.status].includes(target as ItemStatus)) return false;
  if (reason.length > 240 || (target !== "accepted" && !reason.trim())) return false;
  if (current.status === "accepted" || current.status === "waived") {
    const privileged = await tx.execute(sql`SELECT 1 FROM memberships WHERE firm_id=${firm}
      AND user_id=${actor} AND active AND role IN ('owner','admin')`);
    if (!privileged.rows.length) return false;
  }
  if (target === "waived" && !await canWaiveDocuments(tx, firm, actor)) return false;
  await tx.execute(sql`UPDATE request_items SET status=${target}, version=version+1 WHERE firm_id=${firm} AND id=${item}`);
  await tx.execute(sql`
    WITH event AS (
      INSERT INTO request_item_events (firm_id,item_id,actor_id,from_status,to_status,reason)
      VALUES (${firm},${item},${actor},${current.status},${target},${reason || null}) RETURNING firm_id,id
    )
    INSERT INTO checklist_recalculation_outbox (firm_id,event_id) SELECT firm_id,id FROM event
  `);
  return true;
}
