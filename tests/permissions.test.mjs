import assert from "node:assert/strict";
import { test } from "node:test";
import { can } from "../app/permissions.ts";

test("owner, admin and staff capabilities match the approved boundaries", () => {
  for (const [role, ordinary, owner] of [["owner", true, true], ["admin", true, false], ["staff", false, false]]) {
    assert.equal(can(role, "work"), true);
    for (const capability of ["waive","approveEmail","pauseEmail","manageStaff"]) assert.equal(can(role, capability), ordinary);
    for (const capability of ["enableAutomatic","manageAdmins","transferOwnership"]) assert.equal(can(role, capability), owner);
  }
  assert.equal(can("staff","waive",true), true);
  assert.equal(can("staff","approveEmail",true), false);
});
