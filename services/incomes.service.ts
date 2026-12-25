import {
  createSingleAccountEntry,
  deleteSingleAccountEntry,
  updateSingleAccountEntry,
} from "./ledger-entry.service";
import type { Income, IncomeInput } from "@/types/transaction";

/**
 * Records a custom income transaction and adds the amount to the account balance.
 */
export async function createIncomeTransaction(
  incomeData: Omit<IncomeInput, "accountId" | "accountName"> & {
    accountId?: string;
    accountName?: string;
  },
  accountId: string
): Promise<void> {
  await createSingleAccountEntry("incomes", incomeData, accountId, 1);
}

/**
 * Updates an income transaction and adjusts account balances atomically.
 */
export async function updateIncomeTransaction(
  incomeId: string,
  updatedIncomeData: Partial<Income> & { accountId: string; amount: number },
  oldIncomeData: Partial<Income>
): Promise<void> {
  await updateSingleAccountEntry<Income>(
    "incomes",
    incomeId,
    updatedIncomeData,
    oldIncomeData,
    1
  );
}

/**
 * Deletes an income transaction and subtracts its amount from the account balance.
 */
export async function deleteIncomeTransaction(
  incomeId: string,
  incomeData: Partial<Income>
): Promise<void> {
  await deleteSingleAccountEntry<Income>("incomes", incomeId, incomeData, 1);
}
