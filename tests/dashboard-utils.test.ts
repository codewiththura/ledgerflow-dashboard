import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDailyChartData,
  computeDashboardMetrics,
  computeDateRange,
  computePreviousDateRange,
} from "../lib/dashboard-utils.ts";
import type { Expense, Income, Sale } from "../types/transaction.ts";

describe("Dashboard Utilities", () => {
  const sampleSales: Sale[] = [
    {
      id: "s1",
      customerSocialName: "Alice",
      customerEmail: "a@example.com",
      transactionName: "Alice Order",
      transactionMethod: "Kpay",
      accountId: "kpay",
      date: "2026-10-01",
      products: [{ productId: "p1", name: "Course A", price: 100, quantity: 2 }],
      subtotal: 200,
      total: 200,
      shared: true,
      createdBy: "u1",
      createdAt: "2026-10-01T00:00:00Z",
      saleType: "product",
    },
    {
      id: "s2",
      customerSocialName: "Bob",
      customerEmail: "b@example.com",
      transactionName: "Bob Mentorship",
      transactionMethod: "Aya",
      date: "2026-10-02",
      products: [],
      subtotal: 500,
      total: 500,
      shared: false,
      createdBy: "u1",
      createdAt: "2026-10-02T00:00:00Z",
      saleType: "service",
      serviceName: "1:1 Coaching",
      installments: [
        {
          id: "1",
          amount: 250,
          status: "Paid",
          paidDate: "2026-10-03",
          accountId: "aya",
        },
        { id: "2", amount: 250, status: "Pending" },
      ],
    },
  ];

  const sampleExpenses: Expense[] = [
    {
      id: "e1",
      title: "Hosting",
      amount: 50,
      date: "2026-10-01",
      note: "",
      shared: true,
      createdBy: "u1",
      createdAt: "2026-10-01T00:00:00Z",
      expenseType: "business",
    },
    {
      id: "e2",
      title: "Coffee",
      amount: 20,
      date: "2026-10-03",
      note: "",
      shared: false,
      createdBy: "u1",
      createdAt: "2026-10-03T00:00:00Z",
      expenseType: "personal",
    },
  ];

  const sampleIncomes: Income[] = [
    {
      id: "i1",
      title: "Consulting",
      amount: 100,
      accountId: "kpay",
      date: "2026-10-02",
      shared: true,
      createdBy: "u1",
      createdAt: "2026-10-02T00:00:00Z",
    },
  ];

  it("computes dashboard metrics accurately across shared and private records", () => {
    const metrics = computeDashboardMetrics(
      sampleSales,
      sampleExpenses,
      sampleIncomes
    );
    assert.equal(metrics.customerCount, 2);
    assert.equal(metrics.sharedCustomerCount, 1);
    assert.equal(metrics.privateCustomerCount, 1);
    assert.equal(metrics.totalSales, 450); // 200 product + 250 paid installment
    assert.equal(metrics.totalCustomIncome, 100);
    assert.equal(metrics.totalInflow, 550);
    assert.equal(metrics.totalExpenses, 70);
    assert.equal(metrics.businessExpenses, 50);
    assert.equal(metrics.personalExpenses, 20);
    assert.equal(metrics.revenues, 480);
    assert.equal(metrics.sharedRevenues, 250); // (200 + 100) - 50
    assert.equal(metrics.privateRevenues, 230); // 250 - 20
    assert.equal(metrics.topProducts[0].name, "Course A");
  });

  it("credits service installments on paidDate in daily chart data", () => {
    const chart = buildDailyChartData(
      sampleSales,
      sampleExpenses,
      sampleIncomes
    );
    assert.equal(chart.length, 3);
    assert.deepEqual(chart[0], {
      date: "2026-10-01",
      sales: 200,
      expenses: 50,
      sharedSales: 200,
      privateSales: 0,
      sharedExpenses: 50,
      privateExpenses: 0,
    });
    assert.equal(chart[1].date, "2026-10-02");
    assert.equal(chart[1].sales, 100);
    assert.equal(chart[2].date, "2026-10-03");
    assert.equal(chart[2].privateSales, 250);
    assert.equal(chart[2].privateExpenses, 20);
  });

  it("computes matching previous period duration", () => {
    const now = new Date("2026-10-10T12:00:00Z");
    const range = computeDateRange("1w", "", "", now);
    const prev = computePreviousDateRange(range);
    const currentDuration = range.end.getTime() - range.start.getTime();
    const prevDuration = prev.end.getTime() - prev.start.getTime();
    assert.equal(prevDuration, currentDuration);
    assert.equal(prev.end.getTime(), range.start.getTime() - 1);
  });
});
