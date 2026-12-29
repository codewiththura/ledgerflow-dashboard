/**
 * Role-based account visibility, active/closed filtering,
 * and default selection helpers.
 * Uses the admin-configured default account when set, falling back
 * to Moe's Account for non-admin users.
 */

import { isAdminRole } from "./permissions.ts";

export const DEFAULT_USER_ACCOUNT_NAME = "Moe's Account";

export interface AccountAccessShape {
  id?: string;
  name: string;
  status?: "active" | "closed" | string | null;
}

export function isAccountClosed(
  account?: { status?: "active" | "closed" | string | null } | null
): boolean {
  return account?.status === "closed";
}

export function filterActiveAccounts<T extends AccountAccessShape>(
  accounts: T[]
): T[] {
  return accounts.filter((acc) => !isAccountClosed(acc));
}

export function isDefaultUserAccount(accountName?: string | null): boolean {
  return (
    (accountName || "").trim().toLowerCase() ===
    DEFAULT_USER_ACCOUNT_NAME.toLowerCase()
  );
}

/**
 * Returns accounts selectable in transaction dropdowns for the given role.
 * Closed (archived) accounts are excluded from new selections.
 */
export function filterAccountsForRole<T extends AccountAccessShape>(
  accounts: T[],
  role?: string | null,
  preferredDefaultAccountId?: string | null
): T[] {
  const activeAccounts = filterActiveAccounts(accounts);

  if (isAdminRole(role)) {
    return activeAccounts;
  }

  if (preferredDefaultAccountId) {
    const matched = activeAccounts.find(
      (acc) => acc.id === preferredDefaultAccountId
    );
    if (matched) {
      return [matched];
    }
  }

  return activeAccounts.filter((acc) => isDefaultUserAccount(acc.name));
}

export function getDefaultAccountIdForRole<
  T extends AccountAccessShape & { id: string }
>(
  accounts: T[],
  role?: string | null,
  preferredDefaultAccountId?: string | null
): string {
  const activeAccounts = filterActiveAccounts(accounts);

  if (preferredDefaultAccountId) {
    const exists = activeAccounts.some(
      (acc) => acc.id === preferredDefaultAccountId
    );
    if (exists) {
      return preferredDefaultAccountId;
    }
  }

  const visible = filterAccountsForRole(
    activeAccounts,
    role,
    preferredDefaultAccountId
  );
  return visible[0]?.id || "";
}
