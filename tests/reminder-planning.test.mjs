import assert from "node:assert/strict";
import { test } from "node:test";
import { planSyntheticReminder } from "../app/reminder-planning.ts";

const candidate = {
  firmId: "demo-northline", requestId: "request-1", itemId: "item-1",
  itemStatus: "requested", status: "issued", client_status: "active",
  reminders_paused: false, client_paused: false, contactAllowed: true,
  contactSuppressed: false, recipientVerified: true, approvedTemplateVersion: 1, mode: "review",
};

test("review and automatic share a stable synthetic reminder key", () => {
  const draft = planSyntheticReminder(candidate, 1);
  const scheduled = planSyntheticReminder({ ...candidate, mode: "automatic", approvedTemplateVersion: 2 }, 1);
  assert.equal(draft.state, "draft");
  assert.equal(scheduled.state, "scheduled");
  assert.equal(draft.logicalKey, scheduled.logicalKey);
  assert.equal(scheduled.delivery, "synthetic-only");
  assert.notEqual(draft.logicalKey, planSyntheticReminder(candidate, 2).logicalKey);
});

test("ineligible records produce no reminder proposal", () => {
  for (const overrides of [
    { itemStatus: "received" }, { itemStatus: "accepted" }, { itemStatus: "waived" },
    { itemStatus: "needs_replacement" }, { client_paused: true }, { reminders_paused: true },
    { contactAllowed: false }, { contactSuppressed: true }, { recipientVerified: false },
    { approvedTemplateVersion: null }, { status: "draft" }, { client_status: "archived" },
  ]) assert.equal(planSyntheticReminder({ ...candidate, ...overrides }, 1), null);
});
