import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateTransferFee,
  computeAccountCashFlows,
} from "../lib/accounts-utils.ts";

describe("Accounts Utilities", () => {
  it("calculates transfer fees accurately", () => {
    assert.equal(calculateTransferFee(10000, "none", 5), 0);
    assert.equal(calculateTransferFee(10000, "fixed", 500), 500);
    assert.equal(calculateTransferFee(10000, "percent", 1.5), 150);
    assert.equal(calculateTransferFee(0, "percent", 2), 0);
  });

  it("aggregates cash-in, cash-out, and net growth in a single pass", () => {
    const summary = computeAccountCashFlows({
      accounts: [
        {
          id: "kpay",
          name: "Kpay",
          initialBalance: 1000,
          currentBalance: 1700,
          createdBy: "u1",
          createdAt: "2026-01-01",
        },
        {
          id: "aya",
          name: "Aya",
          initialBalance: 500,
          currentBalance: 500,
          createdBy: "u1",
          createdAt: "2026-01-01",
        },
      ],
      sales: [
        { saleType: "product", accountId: "kpay", total: 600 },
        {
          saleType: "service",
          installments: [
            { id: "1", amount: 300, status: "Paid", accountId: "kpay" },
            { id: "2", amount: 300, status: "Pending", accountId: "aya" },
          ],
        },
      ],
      incomes: [{ accountId: "kpay", amount: 100 }],
      expenses: [{ accountId: "kpay", amount: 250 }],
      adjustments: [
        { accountId: "kpay", type: "in", amount: 50 },
        { accountId: "kpay", type: "out", amount: 100 },
        { accountId: "kpay", type: "initial_balance", amount: 1000 },
      ],
    });

    assert.equal(summary.cashInByAccount.kpay, 1050); // 600 + 300 + 100 + 50
    assert.equal(summary.cashOutByAccount.kpay, 350); // 250 + 100
    assert.equal(summary.cashInByAccount.aya, 0);
    assert.equal(summary.totalCash, 2200);
    assert.equal(summary.totalInitialCash, 1500);
    assert.equal(summary.totalExpensesFromAccounts, 250);
    assert.equal(summary.netCashFlow, 700);
  });
});
