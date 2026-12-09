import { routineReminderEligible, type ItemStatus } from "./checklist.ts";

export type ReminderCandidate = Parameters<typeof routineReminderEligible>[1] & {
  firmId: string;
  requestId: string;
  itemId: string;
  itemStatus: ItemStatus;
  contactAllowed: boolean;
  contactSuppressed: boolean;
  recipientVerified: boolean;
  approvedTemplateVersion: number | null;
  mode: "review" | "automatic";
};

export function planSyntheticReminder(candidate: ReminderCandidate, stage: number) {
  if (!Number.isSafeInteger(stage) || stage < 1 ||
      !routineReminderEligible({ status: candidate.itemStatus }, candidate) ||
      !candidate.contactAllowed || candidate.contactSuppressed ||
      !candidate.recipientVerified || !candidate.approvedTemplateVersion) return null;

  return {
    logicalKey: JSON.stringify([candidate.firmId, candidate.requestId, candidate.itemId, "routine", stage]),
    state: candidate.mode === "review" ? "draft" : "scheduled",
    templateVersion: candidate.approvedTemplateVersion,
    delivery: "synthetic-only",
  } as const;
}
