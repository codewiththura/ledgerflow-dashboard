import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildRecentActivity,
  buildRevenueTrendData,
  computeAdjustmentsSummary,
  computeChannelBreakdown,
  computeExpenseBreakdown,
  computePendingInstallments,
  computeProfitMarginPercent,
  computeQuickMetrics,
  computeSalesBreakdown,
  formatPeriodBucketLabel,
  getDefaultChartGranularity,
} from "../lib/dashboard-utils.ts";

describe("Dashboard Sales Breakdown Utility", () => {
  it("separates products and installment-based services accurately", () => {
    const summary = computeSalesBreakdown([
      {
        saleType: "product",
        products: [
          { productId: "p1", name: "Python Book", price: 30000, quantity: 2 },
          { productId: "p2", name: "Docker Guide", price: 40000, quantity: 1 },
        ],
        subtotal: 100000,
        discountAmount: 5000,
        total: 95000,
      },
      {
        saleType: "product",
        products: [
          { productId: "p1", name: "Python Book", price: 30000, quantity: 1 },
        ],
        subtotal: 30000,
        discountAmount: 0,
        total: 30000,
      },
      {
        saleType: "service",
        serviceName: "Fullstack Batch 4",
        serviceType: "Zoom Class",
        total: 430000,
        installments: [
          { amount: 230000, status: "Paid", paidDate: "2026-12-01" },
          { amount: 200000, status: "Pending" },
        ],
      },
      {
        saleType: "service",
        serviceName: "Fullstack Batch 4",
        serviceType: "Zoom Class",
        total: 430000,
        installments: [
          { amount: 430000, status: "Paid", paidDate: "2026-12-05" },
        ],
      },
      {
        saleType: "service",
        serviceName: "1 on 1 Mentorship",
        serviceType: "Mentorship",
        total: 100000,
        installments: [{ amount: 100000, status: "Pending" }],
      },
    ]);

    assert.equal(summary.products.length, 2);
    assert.equal(summary.products[0].name, "Python Book");
    assert.equal(summary.products[0].quantity, 3);
    assert.equal(summary.products[0].revenue, 90000);
    assert.equal(summary.products[1].name, "Docker Guide");
    assert.equal(summary.products[1].quantity, 1);
    assert.equal(summary.products[1].revenue, 40000);
    assert.equal(summary.totalProductQty, 4);
    assert.equal(summary.totalProductGross, 130000);
    assert.equal(summary.totalProductDiscount, 5000);
    assert.equal(summary.totalProductNet, 125000);

    assert.equal(summary.services.length, 2);
    assert.equal(summary.services[0].name, "Fullstack Batch 4");
    assert.equal(summary.services[0].orders, 2);
    assert.equal(summary.services[0].collected, 660000);
    assert.equal(summary.services[0].pending, 200000);
    assert.equal(summary.services[0].contractTotal, 860000);
    assert.equal(summary.services[0].paidOrders, 1);
    assert.equal(summary.services[0].partialOrders, 1);
    assert.equal(summary.services[0].unpaidOrders, 0);

    assert.equal(summary.services[1].name, "1 on 1 Mentorship");
    assert.equal(summary.services[1].collected, 0);
    assert.equal(summary.services[1].pending, 100000);
    assert.equal(summary.services[1].unpaidOrders, 1);

    assert.equal(summary.totalServiceOrders, 3);
    assert.equal(summary.totalServiceCollected, 660000);
    assert.equal(summary.totalServicePending, 300000);
    assert.equal(summary.totalServiceContract, 960000);
  });

  it("handles legacy service sales without installments as pending", () => {
    const summary = computeSalesBreakdown([
      {
        saleType: "service",
        serviceName: "Legacy Service",
        total: 50000,
      },
    ]);

    assert.equal(summary.services.length, 1);
    assert.equal(summary.services[0].collected, 0);
    assert.equal(summary.services[0].pending, 50000);
    assert.equal(summary.services[0].contractTotal, 50000);
  });
});

describe("Chart Granularity & Revenue Trend Builder", () => {
  it("selects smart default granularity by period and custom span", () => {
    const start = new Date(2026, 0, 1);
    const endShort = new Date(2026, 0, 20);
    const endLong = new Date(2026, 5, 1);

    assert.equal(getDefaultChartGranularity(start, endLong, "1w"), "daily");
    assert.equal(getDefaultChartGranularity(start, endLong, "1m"), "daily");
    assert.equal(getDefaultChartGranularity(start, endLong, "3m"), "monthly");
    assert.equal(getDefaultChartGranularity(start, endLong, "1y"), "monthly");
    assert.equal(getDefaultChartGranularity(start, endLong, "3y"), "monthly");
    assert.equal(getDefaultChartGranularity(start, endShort, "custom"), "daily");
    assert.equal(getDefaultChartGranularity(start, endLong, "custom"), "monthly");
  });

  it("formats daily and monthly axis labels", () => {
    assert.equal(formatPeriodBucketLabel("2026-12", "monthly", true), "Dec 26");
    assert.equal(formatPeriodBucketLabel("2026-12", "monthly", false), "Dec");
    assert.equal(formatPeriodBucketLabel("2026-12-05", "daily"), "Dec 5");
  });

  it("zero-fills empty months and buckets cross-month paid installments by paidDate", () => {
    const start = new Date(2026, 9, 1); // Oct 1, 2026
    const end = new Date(2026, 11, 31); // Dec 31, 2026

    const points = buildRevenueTrendData(
      [
        {
          id: "s1",
          saleType: "service",
          date: "2026-09-25", // before range, installment paid inside range!
          total: 400000,
          shared: true,
          installments: [
            { amount: 200000, status: "Paid", paidDate: "2026-09-25" },
            { amount: 200000, status: "Paid", paidDate: "2026-12-10" },
          ],
        },
        {
          id: "s2",
          saleType: "product",
          date: "2026-10-05",
          total: 50000,
          shared: false,
        },
      ],
      [
        {
          id: "e1",
          date: "2026-10-12",
          amount: 20000,
          shared: true,
        },
      ],
      [
        {
          id: "i1",
          date: "2026-12-15",
          amount: 100000,
          shared: true,
        },
      ],
      start,
      end,
      "monthly"
    );

    assert.equal(points.length, 3);
    assert.equal(points[0].date, "2026-10");
    assert.equal(points[0].sales, 50000);
    assert.equal(points[0].expenses, 20000);
    assert.equal(points[0].net, 30000);
    assert.equal(points[0].privateSales, 50000);
    assert.equal(points[0].sharedExpenses, 20000);

    // November is zero-filled
    assert.equal(points[1].date, "2026-11");
    assert.equal(points[1].sales, 0);
    assert.equal(points[1].expenses, 0);
    assert.equal(points[1].net, 0);

    // December includes installment paid on 2026-12-10 + custom income
    assert.equal(points[2].date, "2026-12");
    assert.equal(points[2].sales, 300000);
    assert.equal(points[2].sharedSales, 300000);
    assert.equal(points[2].net, 300000);
  });
});

describe("Pending Installments, Channels, Expenses, Activity & Quick Metrics", () => {
  const sampleSales = [
    {
      id: "svc-1",
      saleType: "service",
      customerSocialName: "Aung Aung",
      customerChannel: "tiktok",
      serviceName: "Fullstack Batch 4",
      serviceType: "Zoom Class",
      date: "2026-12-10",
      createdAt: "2026-12-10T10:00:00Z",
      total: 430000,
      discountAmount: 0,
      installments: [
        { id: "1", amount: 230000, status: "Paid", paidDate: "2026-12-10" },
        { id: "2", amount: 200000, status: "Pending" },
      ],
    },
    {
      id: "svc-2",
      saleType: "service",
      customerSocialName: "Su Su",
      customerChannel: "facebook",
      serviceName: "Fullstack Batch 3",
      serviceType: "Zoom Class",
      date: "2026-11-01",
      createdAt: "2026-11-01T10:00:00Z",
      total: 380000,
      discountAmount: 0,
      installments: [
        { id: "1", amount: 180000, status: "Paid", paidDate: "2026-11-01" },
        { id: "2", amount: 200000, status: "Pending" },
      ],
    },
    {
      id: "prod-1",
      saleType: "product",
      customerSocialName: "Mya Mya",
      customerChannel: "telegram",
      date: "2026-12-12",
      createdAt: "2026-12-12T08:00:00Z",
      products: [{ productId: "p1", name: "Python Book", price: 30000, quantity: 2 }],
      subtotal: 60000,
      discountAmount: 5000,
      total: 55000,
    },
    {
      id: "prod-2",
      saleType: "product",
      customerSocialName: "Kyaw Kyaw",
      date: "2026-12-13",
      createdAt: "2026-12-13T08:00:00Z",
      products: [{ productId: "p2", name: "Docker Guide", price: 45000, quantity: 1 }],
      subtotal: 45000,
      discountAmount: 0,
      total: 45000,
    },
  ];

  it("returns pending installments sorted by date oldest to newest", () => {
    const rows = computePendingInstallments([
      ...sampleSales,
      {
        id: "svc-3",
        saleType: "service",
        customerSocialName: "Min Min",
        serviceName: "Fullstack Batch 2",
        serviceType: "Zoom Class",
        date: "2026-10-15",
        total: 350000,
        installments: [
          { id: "1", amount: 250000, status: "Paid", paidDate: "2026-10-15" },
          { id: "2", amount: 100000, status: "Pending" },
        ],
      },
    ]);
    assert.equal(rows.length, 3);
    assert.equal(rows[0].customer, "Min Min"); // 2026-10-15 (smallest pending, oldest date)
    assert.equal(rows[1].customer, "Su Su"); // 2026-11-01
    assert.equal(rows[1].paidCount, 1);
    assert.equal(rows[1].totalCount, 2);
    assert.equal(rows[2].customer, "Aung Aung"); // 2026-12-10
  });

  it("calculates collected revenue and share percent per channel", () => {
    const channels = computeChannelBreakdown(sampleSales);
    assert.equal(channels[0].channel, "tiktok");
    assert.equal(channels[0].label, "TikTok");
    assert.equal(channels[0].revenue, 230000);
    assert.equal(channels[1].channel, "facebook");
    assert.equal(channels[1].revenue, 180000);
    assert.equal(channels[2].channel, "telegram");
    assert.equal(channels[2].revenue, 55000);
    assert.equal(channels[3].channel, "other");
    assert.equal(channels[3].revenue, 45000);

    const percentSum = channels.reduce((sum, c) => sum + c.sharePercent, 0);
    assert.ok(Math.abs(percentSum - 100) < 0.01);
  });

  it("computes business vs personal expenses and top grouped titles", () => {
    const summary = computeExpenseBreakdown([
      { title: "Internet", amount: 30000, date: "2026-12-01", expenseType: "business" },
      { title: "internet ", amount: 25000, date: "2026-12-10", expenseType: "business" },
      { title: "Coffee", amount: 15000, date: "2026-12-05", expenseType: "personal" },
      { title: "Server", amount: 40000, date: "2026-12-06" }, // missing defaults to business
    ]);

    assert.equal(summary.businessTotal, 95000);
    assert.equal(summary.personalTotal, 15000);
    assert.equal(summary.total, 110000);
    assert.equal(summary.topExpenses[0].title, "Internet");
    assert.equal(summary.topExpenses[0].amount, 55000);
    assert.equal(summary.topExpenses[0].count, 2);

    const manyExpenses = Array.from({ length: 25 }, (_, i) => ({
      title: `Expense ${i + 1}`,
      amount: (i + 1) * 1000,
      date: "2026-12-01",
      expenseType: "business",
    }));
    const capped = computeExpenseBreakdown(manyExpenses, 20);
    assert.equal(capped.topExpenses.length, 20);
    assert.equal(capped.topExpenses[0].title, "Expense 25");
    assert.equal(capped.topExpenses[19].title, "Expense 6");
  });

  it("builds recent activity sorted by date desc and respects limit", () => {
    const feed = buildRecentActivity(
      sampleSales,
      [{ id: "inc-1", title: "Consulting", amount: 120000, date: "2026-12-14", incomeType: "business" }],
      [{ id: "exp-1", title: "Ads", amount: 20000, date: "2026-12-11", expenseType: "business" }],
      4
    );

    assert.equal(feed.length, 4);
    assert.equal(feed[0].type, "income");
    assert.equal(feed[0].date, "2026-12-14");
    assert.equal(feed[1].title, "Docker Guide");
    assert.equal(feed[2].title, "Python Book");
    assert.equal(feed[3].type, "expense");
    assert.equal(feed[3].isInflow, false);
  });

  it("computes quick metrics safely including zero-order edge case", () => {
    const salesWithBuyers = sampleSales.map((s, idx) => ({
      ...s,
      transactionName: idx === 0 ? "Buyer A" : idx === 1 ? "buyer a " : `Buyer ${idx}`,
    }));
    const breakdown = computeSalesBreakdown(salesWithBuyers);
    const metrics = computeQuickMetrics(salesWithBuyers, breakdown);
    assert.equal(metrics.pendingReceivables, 400000);
    assert.equal(metrics.pendingOrdersCount, 2);
    assert.equal(metrics.totalOrders, 4);
    assert.equal(metrics.activeCustomers, 3);
    assert.equal(metrics.totalDiscounts, 5000);
    assert.equal(metrics.averageOrderValue, 510000 / 4);
    assert.ok(metrics.collectionRate !== null);
    assert.ok(Math.abs(metrics.collectionRate - (410000 / 810000) * 100) < 0.01);

    assert.equal(computeProfitMarginPercent(250000, 1000000), 25);
    assert.equal(computeProfitMarginPercent(-50000, 500000), -10);
    assert.equal(computeProfitMarginPercent(0, 0), null);

    const empty = computeQuickMetrics([], computeSalesBreakdown([]));
    assert.equal(empty.collectionRate, null);
    assert.equal(empty.averageOrderValue, 0);
    assert.equal(empty.activeCustomers, 0);
  });

  it("summarizes manual account adjustments strictly within the selected period", () => {
    const start = new Date(2026, 11, 1);
    const end = new Date(2026, 11, 31);
    const summary = computeAdjustmentsSummary(
      [
        { type: "in", amount: 500000, date: "2026-11-15" }, // outside range
        { type: "in", amount: 200000, date: "2026-12-05" },
        { type: "out", amount: 75000, createdAt: "2026-12-20T10:00:00Z" },
        { type: "initial_balance", amount: 999999, date: "2026-12-01" }, // ignored
      ],
      start,
      end
    );

    assert.deepEqual(summary, { cashIn: 200000, cashOut: 75000, net: 125000 });
  });
});
