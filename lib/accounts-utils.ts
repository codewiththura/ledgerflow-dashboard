import type {
  Account,
  AccountAdjustment,
  TransferFeeType,
} from "../types/account.ts";
import type { Expense, Income, Sale } from "../types/transaction.ts";

/**
 * Computes the transfer fee amount based on fee type, base amount, and rate/fixed value.
 */
export function calculateTransferFee(
  amount: number,
  feeType: TransferFeeType,
  rate: number
): number {
  if (feeType === "none" || amount <= 0 || rate <= 0) {
    return 0;
  }
  if (feeType === "percent") {
    return Math.round(((amount * rate) / 100) * 100) / 100;
  }
  return rate;
}

/**
 * Single-pass computation of total cash-in and cash-out per account ID.
 * Runs in O(A + S + I + E + Adj) instead of nested filters.
 */
export function computeAccountCashFlows(params: {
  accounts: Account[];
  sales: Partial<Sale>[];
  incomes: Partial<Income>[];
  expenses: Partial<Expense>[];
  adjustments: Partial<AccountAdjustment>[];
}): {
  cashInByAccount: Record<string, number>;
  cashOutByAccount: Record<string, number>;
  totalCash: number;
  totalInitialCash: number;
  totalExpensesFromAccounts: number;
  netCashFlow: number;
} {
  const cashInByAccount: Record<string, number> = {};
  const cashOutByAccount: Record<string, number> = {};

  let totalCash = 0;
  let totalInitialCash = 0;

  for (const acc of params.accounts) {
    cashInByAccount[acc.id] = 0;
    cashOutByAccount[acc.id] = 0;
    totalCash += acc.currentBalance || 0;
    totalInitialCash += acc.initialBalance || 0;
  }

  for (const sale of params.sales) {
    if (sale.saleType === "service" && sale.installments) {
      for (const inst of sale.installments) {
        if (
          inst.status === "Paid" &&
          inst.accountId &&
          inst.accountId in cashInByAccount
        ) {
          cashInByAccount[inst.accountId] += inst.amount || 0;
        }
      }
    } else if (sale.accountId && sale.accountId in cashInByAccount) {
      cashInByAccount[sale.accountId] += sale.total || 0;
    }
  }

  for (const inc of params.incomes) {
    if (inc.accountId && inc.accountId in cashInByAccount) {
      cashInByAccount[inc.accountId] += inc.amount || 0;
    }
  }

  let totalExpensesFromAccounts = 0;
  for (const exp of params.expenses) {
    if (exp.accountId) {
      totalExpensesFromAccounts += exp.amount || 0;
      if (exp.accountId in cashOutByAccount) {
        cashOutByAccount[exp.accountId] += exp.amount || 0;
      }
    }
  }

  for (const adj of params.adjustments) {
    if (!adj.accountId) continue;
    if (adj.type === "in" && adj.accountId in cashInByAccount) {
      cashInByAccount[adj.accountId] += adj.amount || 0;
    } else if (adj.type === "out" && adj.accountId in cashOutByAccount) {
      cashOutByAccount[adj.accountId] += adj.amount || 0;
    }
  }

  return {
    cashInByAccount,
    cashOutByAccount,
    totalCash,
    totalInitialCash,
    totalExpensesFromAccounts,
    netCashFlow: totalCash - totalInitialCash,
  };
}
