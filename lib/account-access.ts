/**
 * Role-based account visibility and default selection helpers.
 * Uses the admin-configured default account when set, falling back
 * to Moe's Account for non-admin users.
 */

export const DEFAULT_USER_ACCOUNT_NAME = "Moe's Account";

export function isDefaultUserAccount(accountName?: string | null): boolean {
  return (
    (accountName || "").trim().toLowerCase() ===
    DEFAULT_USER_ACCOUNT_NAME.toLowerCase()
  );
}

export function filterAccountsForRole<T extends { id?: string; name: string }>(
  accounts: T[],
  role?: string | null,
  preferredDefaultAccountId?: string | null
): T[] {
  if (role === "admin") {
    return accounts;
  }

  if (preferredDefaultAccountId) {
    const matched = accounts.find((acc) => acc.id === preferredDefaultAccountId);
    if (matched) {
      return [matched];
    }
  }

  return accounts.filter((acc) => isDefaultUserAccount(acc.name));
}

export function getDefaultAccountIdForRole<T extends { id: string; name: string }>(
  accounts: T[],
  role?: string | null,
  preferredDefaultAccountId?: string | null
): string {
  if (preferredDefaultAccountId) {
    const exists = accounts.some((acc) => acc.id === preferredDefaultAccountId);
    if (exists) {
      return preferredDefaultAccountId;
    }
  }

  const visible = filterAccountsForRole(
    accounts,
    role,
    preferredDefaultAccountId
  );
  return visible[0]?.id || "";
}
