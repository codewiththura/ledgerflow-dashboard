/**
 * Centralized Role-Based Access Control (RBAC) & Visibility Isolation.
 *
 * Single source of truth for route guards, query scoping, UI controls,
 * and defensive mutation checks across LedgerFlow.
 *
 * NOTE: Client-side checks improve UX and prevent accidental misuse.
 * True backend enforcement lives in `firestore.rules`.
 */

export type UserRole = "admin" | "moderator";

export interface AuthRoleSubject {
  role?: string | null;
  approved?: boolean | null;
}

export const PUBLIC_PATHS = ["/login", "/signup"] as const;
export const PENDING_PATH = "/pending";
export const ADMIN_ONLY_PATHS = ["/accounts", "/users"] as const;

export function isValidUserRole(role: unknown): role is UserRole {
  return role === "admin" || role === "moderator";
}

export function isAdminRole(role?: string | null): boolean {
  return role === "admin";
}

export function isApprovedUser(subject?: AuthRoleSubject | null): boolean {
  return Boolean(subject && subject.approved === true && isValidUserRole(subject.role));
}

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path);
}

export function isAdminOnlyPath(pathname: string): boolean {
  return ADMIN_ONLY_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

export function canAccessRoute(
  pathname: string,
  role?: string | null
): boolean {
  if (isAdminOnlyPath(pathname)) {
    return isAdminRole(role);
  }
  return true;
}

/** Whether the user can read or query private (`shared: false`) records. */
export function canViewPrivateRecords(role?: string | null): boolean {
  return isAdminRole(role);
}

/** Whether the user must scope list/search queries to `shared == true`. */
export function requiresSharedScope(role?: string | null): boolean {
  return !isAdminRole(role);
}

/** Whether the user can toggle or choose `Shared` vs `Only Me`. */
export function canChangeVisibility(role?: string | null): boolean {
  return isAdminRole(role);
}

/**
 * Normalizes the `shared` flag before writing to Firestore.
 * Non-admin users can only write shared (`true`) records.
 */
export function enforceSharedVisibility(
  role: string | null | undefined,
  requestedShared: boolean
): boolean {
  return canChangeVisibility(role) ? requestedShared : true;
}

/** Whether the user can read, edit, or delete a specific visibility-scoped record. */
export function canModifyScopedRecord(
  role: string | null | undefined,
  recordShared?: boolean | null
): boolean {
  if (isAdminRole(role)) return true;
  return role === "moderator" && recordShared === true;
}

/** Sales, income, and expense management for approved roles. */
export function canManageLedgerRecord(role?: string | null): boolean {
  return isValidUserRole(role);
}

export function canDeleteProduct(role?: string | null): boolean {
  return isAdminRole(role);
}

export function canManageAccounts(role?: string | null): boolean {
  return isAdminRole(role);
}

export function canManageUsers(role?: string | null): boolean {
  return isAdminRole(role);
}

export function canManageAppSettings(role?: string | null): boolean {
  return isAdminRole(role);
}
