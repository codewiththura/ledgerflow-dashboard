import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canAccessRoute,
  canChangeVisibility,
  canDeleteProduct,
  canManageAccounts,
  canManageAppSettings,
  canManageLedgerRecord,
  canManageUsers,
  canModifyScopedRecord,
  canViewPrivateRecords,
  enforceSharedVisibility,
  isAdminOnlyPath,
  isAdminRole,
  isApprovedUser,
  isPublicPath,
  isValidUserRole,
  requiresSharedScope,
} from "../lib/permissions.ts";

describe("Centralized RBAC & Visibility Isolation", () => {
  it("validates user roles and approval strictly", () => {
    assert.equal(isValidUserRole("admin"), true);
    assert.equal(isValidUserRole("moderator"), true);
    assert.equal(isValidUserRole("owner"), false);
    assert.equal(isValidUserRole(null), false);

    assert.equal(isAdminRole("admin"), true);
    assert.equal(isAdminRole("moderator"), false);

    assert.equal(isApprovedUser({ role: "admin", approved: true }), true);
    assert.equal(isApprovedUser({ role: "moderator", approved: true }), true);
    assert.equal(isApprovedUser({ role: "moderator", approved: false }), false);
    assert.equal(isApprovedUser({ role: "hacker", approved: true }), false);
    assert.equal(isApprovedUser(null), false);
  });

  it("enforces public and admin-only route guards", () => {
    assert.equal(isPublicPath("/login"), true);
    assert.equal(isPublicPath("/signup"), true);
    assert.equal(isPublicPath("/dashboard"), false);

    assert.equal(isAdminOnlyPath("/accounts"), true);
    assert.equal(isAdminOnlyPath("/accounts/detail"), true);
    assert.equal(isAdminOnlyPath("/users"), true);
    assert.equal(isAdminOnlyPath("/sales"), false);
    assert.equal(isAdminOnlyPath("/settings"), false);

    assert.equal(canAccessRoute("/accounts", "admin"), true);
    assert.equal(canAccessRoute("/accounts", "moderator"), false);
    assert.equal(canAccessRoute("/users", "admin"), true);
    assert.equal(canAccessRoute("/users", "moderator"), false);
    assert.equal(canAccessRoute("/dashboard", "moderator"), true);
    assert.equal(canAccessRoute("/settings", "moderator"), true);
  });

  it("isolates private records and enforces shared visibility for moderators", () => {
    assert.equal(canViewPrivateRecords("admin"), true);
    assert.equal(canViewPrivateRecords("moderator"), false);

    assert.equal(requiresSharedScope("admin"), false);
    assert.equal(requiresSharedScope("moderator"), true);
    assert.equal(requiresSharedScope(undefined), true);

    assert.equal(canChangeVisibility("admin"), true);
    assert.equal(canChangeVisibility("moderator"), false);

    // Admin can set either; moderator is ALWAYS forced to shared: true
    assert.equal(enforceSharedVisibility("admin", false), false);
    assert.equal(enforceSharedVisibility("admin", true), true);
    assert.equal(enforceSharedVisibility("moderator", false), true);
    assert.equal(enforceSharedVisibility(null, false), true);

    // Record-level modification isolation
    assert.equal(canModifyScopedRecord("admin", false), true);
    assert.equal(canModifyScopedRecord("admin", true), true);
    assert.equal(canModifyScopedRecord("moderator", true), true);
    assert.equal(canModifyScopedRecord("moderator", false), false);
    assert.equal(canModifyScopedRecord("moderator", undefined), false);
    assert.equal(canModifyScopedRecord(null, true), false);
  });

  it("guards admin-only management capabilities", () => {
    assert.equal(canManageLedgerRecord("admin"), true);
    assert.equal(canManageLedgerRecord("moderator"), true);
    assert.equal(canManageLedgerRecord("guest"), false);

    assert.equal(canDeleteProduct("admin"), true);
    assert.equal(canDeleteProduct("moderator"), false);

    assert.equal(canManageAccounts("admin"), true);
    assert.equal(canManageAccounts("moderator"), false);

    assert.equal(canManageUsers("admin"), true);
    assert.equal(canManageUsers("moderator"), false);

    assert.equal(canManageAppSettings("admin"), true);
    assert.equal(canManageAppSettings("moderator"), false);
  });
});
