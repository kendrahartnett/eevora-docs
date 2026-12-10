import { sql } from "drizzle-orm";
import { previewSyntheticAudience, type CampaignSegment } from "./campaign-audience.ts";
import type { withStaffFirm } from "./staff-db";

type Tx = Parameters<Parameters<typeof withStaffFirm>[2]>[0];

export async function campaignAudience(tx: Tx, firm: string, segment: CampaignSegment) {
  const contacts = (await tx.execute<{ firmId:string;clientId:string;relationship:CampaignSegment;email:string|null;annualOutreachAllowed:boolean;suppressed:boolean }>(sql`
    SELECT firm_id AS "firmId",id AS "clientId",relationship,contact_email AS email,
      annual_outreach_allowed AS "annualOutreachAllowed",annual_outreach_suppressed AS suppressed
    FROM clients WHERE firm_id=${firm} ORDER BY id
  `)).rows;
  return previewSyntheticAudience(firm,[segment],contacts);
}

export async function runDueCampaigns(tx: Tx, firm: string, now = new Date()) {
  const due = (await tx.execute<{id:string;season:number;segment:CampaignSegment}>(sql`
    SELECT id,season,segment FROM annual_campaigns WHERE firm_id=${firm} AND state='scheduled'
      AND approved_by IS NOT NULL AND due_at<=${now.toISOString()} FOR UPDATE SKIP LOCKED
  `)).rows;
  for (const campaign of due) {
    const audience = await campaignAudience(tx,firm,campaign.segment);
    let simulated = 0;
    for (const {email} of audience) {
      const inserted = await tx.execute(sql`INSERT INTO annual_campaign_recipients(firm_id,season,address,campaign_id)
        VALUES (${firm},${campaign.season},${email},${campaign.id}) ON CONFLICT DO NOTHING`);
      simulated += inserted.rowCount ?? 0;
    }
    await tx.execute(sql`INSERT INTO annual_campaign_runs(firm_id,campaign_id,eligible,simulated)
      VALUES (${firm},${campaign.id},${audience.length},${simulated})`);
    await tx.execute(sql`UPDATE annual_campaigns SET state='complete' WHERE firm_id=${firm} AND id=${campaign.id}`);
  }
  return due.length;
}
