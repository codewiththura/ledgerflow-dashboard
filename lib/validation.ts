/**
 * Shared validation helpers for forms and domain entities.
 */

export interface LedgerEntryValidationInput {
  title: string;
  amount: string | number;
  accountId: string;
  date: string;
}

export interface LedgerEntryValidationResult {
  isValid: boolean;
  error: string | null;
  parsedAmount: number;
}

export function parsePositiveNumber(value: string | number): number | null {
  const parsed = typeof value === "number" ? value : parseFloat(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export function parseNonNegativeNumber(value: string | number): number | null {
  const parsed = typeof value === "number" ? value : parseFloat(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return parsed;
}

export function validateLedgerEntryInput(
  input: LedgerEntryValidationInput,
  labels: { titleLabel: string; accountError: string }
): LedgerEntryValidationResult {
  const trimmedTitle = (input.title || "").trim();
  if (!trimmedTitle) {
    return {
      isValid: false,
      error: `${labels.titleLabel} is required.`,
      parsedAmount: 0,
    };
  }

  const parsedAmount = parsePositiveNumber(input.amount);
  if (parsedAmount === null) {
    return {
      isValid: false,
      error: "Amount must be a valid positive number.",
      parsedAmount: 0,
    };
  }

  if (!input.accountId || !input.accountId.trim()) {
    return {
      isValid: false,
      error: labels.accountError,
      parsedAmount: 0,
    };
  }

  if (!input.date || !input.date.trim()) {
    return {
      isValid: false,
      error: "Date is required.",
      parsedAmount: 0,
    };
  }

  return {
    isValid: true,
    error: null,
    parsedAmount,
  };
}

/**
 * Shared RBAC check for records manageable by both admin and moderator roles.
 */
export function canManageLedgerRecord(
  userRole?: "admin" | "moderator" | string | null
): boolean {
  return userRole === "admin" || userRole === "moderator";
}
