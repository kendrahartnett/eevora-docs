import { createHash, randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import type { withStaffFirm } from "./staff-db";

export const hashLink = (token: string) => createHash("sha256").update(token).digest("hex");
type Tx = Parameters<Parameters<typeof withStaffFirm>[2]>[0];

export async function createSyntheticLink(tx: Tx, firm: string, request: string) {
  const token = randomBytes(32).toString("base64url");
  const result = await tx.execute(sql`
    INSERT INTO synthetic_client_links(firm_id,request_id,token_hash,expires_at)
    SELECT r.firm_id,r.id,${hashLink(token)},now()+interval '30 minutes' FROM requests r
    JOIN engagements e ON (e.firm_id,e.id)=(r.firm_id,r.engagement_id)
    JOIN clients c ON (c.firm_id,c.id)=(e.firm_id,e.client_id)
    WHERE r.firm_id=${firm} AND r.id=${request} AND r.status='issued'
      AND c.status='active' AND c.contact_email LIKE '%@example.invalid'
  `);
  return result.rowCount ? token : null;
}
