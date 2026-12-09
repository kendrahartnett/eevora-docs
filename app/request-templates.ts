import { sql } from "drizzle-orm";
import type { withStaffFirm } from "./staff-db";

type Transaction = Parameters<Parameters<typeof withStaffFirm>[2]>[0];

export async function publishTemplate(tx: Transaction, firm: string, name: string, checklist: string, id?: string) {
  const labels = checklist.split(/\r?\n/).map(label => label.trim()).filter(Boolean);
  if (!name || name.length > 120 || !labels.length || labels.length > 25 || labels.some(label => label.length > 120)) return false;
  const result = id
    ? await tx.execute<{ id: string }>(sql`UPDATE request_templates SET name=${name} WHERE firm_id=${firm} AND id=${id} RETURNING id`)
    : await tx.execute<{ id: string }>(sql`INSERT INTO request_templates(firm_id,name) VALUES (${firm},${name}) RETURNING id`);
  const template = result.rows[0]?.id;
  if (!template) return false;
  await tx.execute(sql`INSERT INTO request_template_versions(firm_id,template_id,version,labels)
    SELECT ${firm},${template},coalesce(max(version),0)+1,ARRAY[${sql.join(labels.map(label => sql`${label}`), sql`, `)}]::text[]
    FROM request_template_versions WHERE firm_id=${firm} AND template_id=${template}`);
  return true;
}

export async function createDraftRequest(tx: Transaction, firm: string, engagement: string, template?: { id: string; version: number }) {
  const version = template && (await tx.execute<{ labels: string[] }>(sql`
    SELECT labels FROM request_template_versions WHERE firm_id=${firm} AND template_id=${template.id} AND version=${template.version}
  `)).rows[0];
  if (template && !version) return false;
  const [request] = (await tx.execute<{ id: string }>(sql`
    INSERT INTO requests(firm_id,engagement_id,template_id,template_version)
    SELECT e.firm_id,e.id,${template?.id ?? null},${template?.version ?? null} FROM engagements e
    JOIN clients c ON (c.firm_id,c.id)=(e.firm_id,e.client_id)
    WHERE e.firm_id=${firm} AND e.id=${engagement} AND e.status IN ('draft','open') AND c.status='active'
    RETURNING id
  `)).rows;
  if (!request) return false;
  if (version) {
    await tx.execute(sql`INSERT INTO request_items(firm_id,request_id,label) VALUES ${sql.join(
      version.labels.map(label => sql`(${firm},${request.id},${label})`), sql`, `)}`);
  }
  return true;
}
