import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  createSingleAccountEntry,
  deleteSingleAccountEntry,
  updateSingleAccountEntry,
} from "./ledger-entry.service";
import type { Expense, ExpenseInput } from "@/types/transaction";

/**
 * Records an expense transaction and subtracts the amount from the account balance.
 */
export async function createExpenseTransaction(
  expenseData: Omit<ExpenseInput, "accountId" | "accountName"> & {
    accountId?: string;
    accountName?: string;
  },
  accountId: string
): Promise<void> {
  await createSingleAccountEntry("expenses", expenseData, accountId, -1);
}

/**
 * Updates an expense transaction and adjusts account balances atomically.
 */
export async function updateExpenseTransaction(
  expenseId: string,
  updatedExpenseData: Partial<Expense> & { accountId: string; amount: number },
  oldExpenseData: Partial<Expense>
): Promise<void> {
  await updateSingleAccountEntry<Expense>(
    "expenses",
    expenseId,
    updatedExpenseData,
    oldExpenseData,
    -1
  );
}

/**
 * Deletes an expense transaction and adds its amount back to the account balance.
 */
export async function deleteExpenseTransaction(
  expenseId: string,
  expenseData: Partial<Expense>
): Promise<void> {
  await deleteSingleAccountEntry<Expense>("expenses", expenseId, expenseData, -1);
}

export async function toggleExpenseVisibility(
  expenseId: string,
  currentShared: boolean
): Promise<void> {
  await updateDoc(doc(db, "expenses", expenseId), { shared: !currentShared });
}
