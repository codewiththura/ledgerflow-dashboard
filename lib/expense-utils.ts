import {
  canManageLedgerRecord,
  validateLedgerEntryInput,
  type LedgerEntryValidationInput,
  type LedgerEntryValidationResult,
} from "./validation.ts";

/**
 * Utility functions, validation, and permissions for Expense operations.
 */

export type ExpenseValidationInput = LedgerEntryValidationInput;
export type ExpenseValidationResult = LedgerEntryValidationResult;

/**
 * Validates expense form fields for create and edit operations.
 */
export function validateExpenseInput(
  input: ExpenseValidationInput
): ExpenseValidationResult {
  return validateLedgerEntryInput(input, {
    titleLabel: "Expense title",
    accountError: "Please select a payment account.",
  });
}

/**
 * Determines whether a user profile is authorized to edit or delete an expense in the UI.
 * Consistent with sales permissions where both admin and user view (moderator)
 * can modify and delete accessible records.
 */
export function canManageExpense(
  userRole?: "admin" | "moderator" | string | null
): boolean {
  return canManageLedgerRecord(userRole);
}
