import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_USER_ACCOUNT_NAME,
  filterAccountsForRole,
  filterActiveAccounts,
  getDefaultAccountIdForRole,
  isAccountClosed,
  isDefaultUserAccount,
} from "../lib/account-access.ts";

const sampleAccounts = [
  { id: "acc-1", name: "Kpay" },
  { id: "acc-2", name: "Aya" },
  { id: "acc-3", name: "Moe's Account" },
  { id: "acc-4", name: "Cash" },
];

describe("Account Access Helpers", () => {
  it("matches Moe's Account case-insensitively and ignores outer whitespace", () => {
    assert.equal(isDefaultUserAccount(DEFAULT_USER_ACCOUNT_NAME), true);
    assert.equal(isDefaultUserAccount("  moe's account  "), true);
    assert.equal(isDefaultUserAccount("Kpay"), false);
    assert.equal(isDefaultUserAccount(""), false);
    assert.equal(isDefaultUserAccount(null), false);
  });

  it("shows all accounts to admin", () => {
    const result = filterAccountsForRole(sampleAccounts, "admin");
    assert.equal(result.length, 4);
  });

  it("shows only Moe's Account to non-admin users", () => {
    const modResult = filterAccountsForRole(sampleAccounts, "moderator");
    assert.deepEqual(modResult, [{ id: "acc-3", name: "Moe's Account" }]);

    const guestResult = filterAccountsForRole(sampleAccounts, undefined);
    assert.deepEqual(guestResult, [{ id: "acc-3", name: "Moe's Account" }]);
  });

  it("returns Moe's Account id as default for non-admin users", () => {
    assert.equal(getDefaultAccountIdForRole(sampleAccounts, "moderator"), "acc-3");
    assert.equal(getDefaultAccountIdForRole(sampleAccounts, "admin"), "acc-1");
    assert.equal(
      getDefaultAccountIdForRole([{ id: "acc-1", name: "Kpay" }], "moderator"),
      ""
    );
  });

  it("respects admin-configured preferred default account id for all roles", () => {
    assert.deepEqual(
      filterAccountsForRole(sampleAccounts, "moderator", "acc-2"),
      [{ id: "acc-2", name: "Aya" }]
    );
    assert.equal(filterAccountsForRole(sampleAccounts, "admin", "acc-2").length, 4);
    assert.equal(
      getDefaultAccountIdForRole(sampleAccounts, "admin", "acc-4"),
      "acc-4"
    );
    assert.equal(
      getDefaultAccountIdForRole(sampleAccounts, "moderator", "acc-4"),
      "acc-4"
    );
    // Falls back to Moe's Account if preferred id does not exist
    assert.deepEqual(
      filterAccountsForRole(sampleAccounts, "moderator", "missing-id"),
      [{ id: "acc-3", name: "Moe's Account" }]
    );
  });

  it("excludes closed accounts from active lists, role filters, and defaults", () => {
    const mixed = [
      { id: "acc-1", name: "Kpay", status: "closed" as const },
      { id: "acc-2", name: "Aya", status: "active" as const },
      { id: "acc-3", name: "Moe's Account" },
    ];

    assert.equal(isAccountClosed(mixed[0]), true);
    assert.equal(isAccountClosed(mixed[1]), false);
    assert.equal(isAccountClosed(mixed[2]), false);

    assert.equal(filterActiveAccounts(mixed).length, 2);
    assert.equal(filterAccountsForRole(mixed, "admin").length, 2);
    assert.equal(getDefaultAccountIdForRole(mixed, "admin", "acc-1"), "acc-2");
    assert.equal(
      getDefaultAccountIdForRole(mixed, "moderator", "acc-1"),
      "acc-3"
    );
  });
});
