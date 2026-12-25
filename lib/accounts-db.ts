/**
 * Facade module re-exporting domain types and transactional Firestore services.
 * Preserves backward compatibility with existing imports from `@/lib/accounts-db`.
 */
export type { Account, AccountAdjustment } from "@/types/account";
export type { Installment } from "@/types/transaction";

export {
  getAccountIdByName,
  initializeDefaultAccounts,
  createAccount,
  adjustAccountBalance,
  updateAccountName,
  updateAccountDetails,
  updateAdjustmentTransaction,
  transferAccountFunds,
  deleteAdjustmentTransaction,
  recalculateAccountBalances,
} from "@/services/accounts.service";

export {
  createSaleTransaction,
  updateSaleTransaction,
  deleteSaleTransaction,
} from "@/services/sales.service";

export {
  createExpenseTransaction,
  updateExpenseTransaction,
  deleteExpenseTransaction,
} from "@/services/expenses.service";

export {
  createIncomeTransaction,
  updateIncomeTransaction,
  deleteIncomeTransaction,
} from "@/services/incomes.service";
