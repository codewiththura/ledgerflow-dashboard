"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { collection, orderBy, query, where } from "firebase/firestore";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AdminBreakdownGrid } from "@/components/dashboard/admin-breakdown-grid";
import { KpiCards } from "@/components/dashboard/kpi-cards";
import { TopProductsTable } from "@/components/dashboard/top-products-table";
import { LoadingSpinner } from "@/components/loading-spinner";
import { NavLayout } from "@/components/nav-layout";
import { useAuth } from "@/context/auth-context";
import { useAccounts } from "@/hooks/use-accounts";
import { useFirestoreCollection } from "@/hooks/use-firestore-collection";
import {
  buildDailyChartData,
  computeDashboardMetrics,
  computeDateRange,
  computePreviousDateRange,
  filterByDateRange,
  type DashboardFilterType,
} from "@/lib/dashboard-utils";
import { db } from "@/lib/firebase";
import type { AccountAdjustment } from "@/types/account";
import type { Expense, Income, Sale } from "@/types/transaction";

const RevenueTrendChart = dynamic(
  () =>
    import("@/components/dashboard/dashboard-charts").then(
      (mod) => mod.RevenueTrendChart
    ),
  {
    ssr: false,
    loading: () => (
      <div className="lg:col-span-2 flex h-[360px] items-center justify-center rounded-xl border border-border bg-card">
        <LoadingSpinner size="sm" />
      </div>
    ),
  }
);

const AdminAnalyticsCharts = dynamic(
  () =>
    import("@/components/dashboard/dashboard-charts").then(
      (mod) => mod.AdminAnalyticsCharts
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[320px] items-center justify-center rounded-xl border border-border bg-card">
        <LoadingSpinner size="sm" />
      </div>
    ),
  }
);

const FILTER_OPTIONS: { value: DashboardFilterType; label: string }[] = [
  { value: "1w", label: "Last 7 Days" },
  { value: "1m", label: "Last 30 Days" },
  { value: "3m", label: "Last 90 Days" },
  { value: "1y", label: "Last 1 Year" },
  { value: "18m", label: "Last 1.5 Years" },
  { value: "2y", label: "Last 2 Years" },
  { value: "3y", label: "Last 3 Years" },
  { value: "custom", label: "Custom Date" },
];

export default function DashboardPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";

  const [filter, setFilter] = useState<DashboardFilterType>("1y");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Scoped Firestore subscriptions
  const salesQuery = useMemo(() => {
    if (!profile) return null;
    return isAdmin
      ? query(collection(db, "sales"), orderBy("date", "asc"))
      : query(
          collection(db, "sales"),
          where("shared", "==", true),
          orderBy("date", "asc")
        );
  }, [profile, isAdmin]);
  const { items: sales, loading: loadingSales } =
    useFirestoreCollection<Sale>(salesQuery);

  const incomesQuery = useMemo(() => {
    if (!profile) return null;
    return isAdmin
      ? query(collection(db, "incomes"), orderBy("date", "asc"))
      : query(
          collection(db, "incomes"),
          where("shared", "==", true),
          orderBy("date", "asc")
        );
  }, [profile, isAdmin]);
  const { items: incomes } = useFirestoreCollection<Income>(incomesQuery);

  const expensesQuery = useMemo(() => {
    if (!profile) return null;
    return isAdmin
      ? query(collection(db, "expenses"), orderBy("date", "asc"))
      : query(
          collection(db, "expenses"),
          where("shared", "==", true),
          orderBy("date", "asc")
        );
  }, [profile, isAdmin]);
  const { items: expenses, loading: loadingExpenses } =
    useFirestoreCollection<Expense>(expensesQuery);

  const { accounts, loading: loadingAccounts } = useAccounts(isAdmin);

  const adjustmentsQuery = useMemo(
    () =>
      isAdmin
        ? query(
            collection(db, "account_adjustments"),
            orderBy("createdAt", "desc")
          )
        : null,
    [isAdmin]
  );
  const { items: adjustments, loading: loadingAdjustments } =
    useFirestoreCollection<AccountAdjustment>(adjustmentsQuery);

  // Date ranges
  const dateRange = useMemo(
    () => computeDateRange(filter, startDate, endDate),
    [filter, startDate, endDate]
  );
  const prevDateRange = useMemo(
    () => computePreviousDateRange(dateRange),
    [dateRange]
  );

  // Current & previous period slices
  const currentData = useMemo(
    () => ({
      sales: filterByDateRange(sales, dateRange),
      expenses: filterByDateRange(expenses, dateRange),
      incomes: filterByDateRange(incomes, dateRange),
    }),
    [sales, expenses, incomes, dateRange]
  );

  const prevData = useMemo(
    () => ({
      sales: filterByDateRange(sales, prevDateRange),
      expenses: filterByDateRange(expenses, prevDateRange),
      incomes: filterByDateRange(incomes, prevDateRange),
    }),
    [sales, expenses, incomes, prevDateRange]
  );

  const metrics = useMemo(
    () =>
      computeDashboardMetrics(
        currentData.sales,
        currentData.expenses,
        currentData.incomes
      ),
    [currentData]
  );

  const prevMetrics = useMemo(
    () =>
      computeDashboardMetrics(prevData.sales, prevData.expenses, prevData.incomes),
    [prevData]
  );

  const chartData = useMemo(
    () =>
      buildDailyChartData(
        currentData.sales,
        currentData.expenses,
        currentData.incomes
      ),
    [currentData]
  );

  const totalAvailableBalance = useMemo(
    () => accounts.reduce((sum, acc) => sum + (acc.currentBalance || 0), 0),
    [accounts]
  );

  const adjustmentTotals = useMemo(() => {
    let cashIn = 0;
    let cashOut = 0;
    for (const adj of adjustments) {
      if (adj.type === "in") cashIn += adj.amount;
      else if (adj.type === "out") cashOut += adj.amount;
    }
    return {
      cashIn,
      cashOut,
      net: cashIn - cashOut,
    };
  }, [adjustments]);

  const showCompare =
    filter !== "custom" || (startDate !== "" && endDate !== "");
  const loading =
    loadingSales ||
    loadingExpenses ||
    (isAdmin && (loadingAccounts || loadingAdjustments));

  return (
    <NavLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold font-sans tracking-tight">
              Performance Dashboard
            </h2>
            <p className="text-sm text-muted-foreground font-sans">
              Financial performance summaries and charts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {filter === "custom" && (
              <div className="flex items-center gap-2 border border-border rounded px-2 py-1 bg-card">
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="border-none h-7 p-0 focus-visible:ring-0 text-xs w-28"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="border-none h-7 p-0 focus-visible:ring-0 text-xs w-28"
                />
              </div>
            )}
            <Select
              value={filter}
              onValueChange={(val) => setFilter(val as DashboardFilterType)}
            >
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Select period" />
              </SelectTrigger>
              <SelectContent>
                {FILTER_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {loading ? (
          <LoadingSpinner size="lg" className="py-24" />
        ) : (
          <>
            <KpiCards
              metrics={metrics}
              prevMetrics={prevMetrics}
              showCompare={showCompare}
              isAdmin={isAdmin}
              totalAvailableBalance={totalAvailableBalance}
            />

            {isAdmin && (
              <AdminBreakdownGrid
                metrics={metrics}
                prevMetrics={prevMetrics}
                showCompare={showCompare}
                totalAdjustments={adjustmentTotals.net}
                totalAdjustmentCashIn={adjustmentTotals.cashIn}
                totalAdjustmentCashOut={adjustmentTotals.cashOut}
              />
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <RevenueTrendChart chartData={chartData} />
              <TopProductsTable topProducts={metrics.topProducts} />
            </div>

            {isAdmin && (
              <AdminAnalyticsCharts chartData={chartData} metrics={metrics} />
            )}
          </>
        )}
      </div>
    </NavLayout>
  );
}
