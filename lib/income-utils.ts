import type { Income } from "../types/transaction.ts";
import {
  canManageLedgerRecord,
  validateLedgerEntryInput,
  type LedgerEntryValidationInput,
  type LedgerEntryValidationResult,
} from "./validation.ts";

/**
 * Utility functions, validation, and permissions for Custom Income operations.
 */

export type { Income };
export type IncomeValidationInput = LedgerEntryValidationInput;
export type IncomeValidationResult = LedgerEntryValidationResult;

/**
 * Validates income form fields for create and edit operations.
 */
export function validateIncomeInput(
  input: IncomeValidationInput
): IncomeValidationResult {
  return validateLedgerEntryInput(input, {
    titleLabel: "Income title",
    accountError: "Please select a deposit account.",
  });
}

/**
 * Determines whether a user profile is authorized to edit or delete an income entry in the UI.
 * Consistent with sales and expenses permissions where both admin and moderator
 * can manage records.
 */
export function canManageIncome(
  userRole?: "admin" | "moderator" | string | null
): boolean {
  return canManageLedgerRecord(userRole);
}
