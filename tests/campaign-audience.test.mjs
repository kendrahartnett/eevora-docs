import assert from "node:assert/strict";
import { test } from "node:test";
import { previewSyntheticAudience } from "../app/campaign-audience.ts";

test("annual preview respects firm, segment, permission, suppression and synthetic-only deduplication", () => {
  const contact = { firmId: "north", clientId: "first", relationship: "previous",
    email: " Demo@EXAMPLE.INVALID ", annualOutreachAllowed: true, suppressed: false };
  const records = [
    contact,
    { ...contact, clientId: "duplicate", email: "demo@example.invalid" },
    { ...contact, firmId: "other", suppressed: true },
    { ...contact, email: "blocked@example.invalid" },
    { ...contact, email: "blocked@example.invalid", suppressed: true, relationship: "current" },
    { ...contact, email: "wrong-segment@example.invalid", relationship: "current" },
    { ...contact, email: "no-permission@example.invalid", annualOutreachAllowed: false },
    { ...contact, firmId: "other", email: "wrong-firm@example.invalid" },
    { ...contact, email: "real@example.com" },
  ];
  assert.deepEqual(previewSyntheticAudience("north", ["previous"], records), [{ clientId: "first", email: "demo@example.invalid" }]);
});
