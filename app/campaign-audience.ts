export type CampaignSegment = "current" | "previous" | "prospective";

export type CampaignContact = {
  firmId: string;
  clientId: string;
  relationship: CampaignSegment;
  email: string | null;
  annualOutreachAllowed: boolean;
  suppressed: boolean;
};

export function previewSyntheticAudience(firmId: string, segments: readonly CampaignSegment[], contacts: readonly CampaignContact[]) {
  const recipients = new Map<string, { clientId: string; email: string }>();
  const blocked = new Set(contacts.filter(contact => contact.firmId === firmId && contact.suppressed)
    .map(contact => contact.email?.trim().toLowerCase()));
  for (const contact of contacts) {
    const email = contact.email?.trim().toLowerCase();
    if (contact.firmId !== firmId || !segments.includes(contact.relationship) || !contact.annualOutreachAllowed ||
      !email || !/^[^\s@]+@example\.invalid$/.test(email) || blocked.has(email) || recipients.has(email)) continue;
    recipients.set(email, { clientId: contact.clientId, email });
  }
  return [...recipients.values()];
}
