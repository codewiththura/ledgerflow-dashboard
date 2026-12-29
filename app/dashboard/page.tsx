"use client";

import React, { useEffect, useState, useMemo } from "react";
import {
  collection,
  onSnapshot,
  query,
  where,
  orderBy,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Account, AccountAdjustment } from "@/lib/accounts-db";
import { useAuth } from "@/context/auth-context";
import {
  buildRecentActivity,
  buildRevenueTrendData,
  computeChannelBreakdown,
  computeExpenseBreakdown,
  computePendingInstallments,
  computeProfitMarginPercent,
  computeQuickMetrics,
  computeSalesBreakdown,
  formatPeriodBucketLabel,
  getDefaultChartGranularity,
  type ChartGranularity,
} from "@/lib/dashboard-utils";
import { NavLayout } from "@/components/nav-layout";
import { DataErrorState } from "@/components/data-error-state";
import { RevenueTrendCard } from "@/components/dashboard/revenue-trend-card";
import { QuickMetricsStrip } from "@/components/dashboard/quick-metrics-strip";
import { PendingInstallmentsCard } from "@/components/dashboard/pending-installments-card";
import { SalesByChannelCard } from "@/components/dashboard/sales-by-channel-card";
import { ExpenseBreakdownCard } from "@/components/dashboard/expense-breakdown-card";
import { RecentActivityCard } from "@/components/dashboard/recent-activity-card";
import type {
  Expense,
  FilterType,
  IncomeItem,
  Sale,
} from "@/components/dashboard/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  TrendingUp,
  Coins,
  Wallet,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  ArrowUpRight,
  Banknote,
  Percent,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts";

interface CompareBadgeProps {
  current: number;
  previous: number;
  isCurrency?: boolean;
  isExpense?: boolean;
}

function CompareBadge({
  current,
  previous,
  isCurrency = true,
  isExpense = false,
}: CompareBadgeProps) {
  const diff = current - previous;

  // Percent calculation
  let percent = 0;
  if (previous !== 0) {
    percent = (diff / previous) * 100;
  } else if (current !== 0) {
    percent = current > 0 ? 100 : -100;
  }

  if (diff === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground bg-muted/40 rounded-md">
        0%
      </span>
    );
  }

  const isPositiveChange = diff > 0;
  // For expenses, decrease is good/green, increase is bad/red
  const isFavorable = isExpense ? !isPositiveChange : isPositiveChange;

  const colorClass = isFavorable
    ? "text-emerald-600 dark:text-emerald-400"
    : "text-rose-600 dark:text-rose-400";

  const Icon = isPositiveChange ? ArrowUp : ArrowDown;
  const prefix = isPositiveChange ? "+" : "-";

  const formattedDiff = isCurrency
    ? `${Math.abs(diff).toLocaleString()} Ks`
    : `${Math.abs(diff).toLocaleString()}`;

  const formattedPercent = `(${isPositiveChange ? "+" : "-"}${Math.abs(percent).toFixed(1)}%)`;

  return (
    <span
      className={`inline-flex items-center gap-0.5 text-xs font-medium rounded-full transition-all duration-300 ${colorClass}`}
    >
      <Icon className="h-3 w-3 sm:h-3.5 sm:w-3.5 stroke-[2.5]" />
      <span>
        {prefix}
        {formattedDiff} {formattedPercent}
      </span>
    </span>
  );
}

const computeMetrics = (
  filteredSales: Sale[],
  filteredExpenses: Expense[],
  filteredIncomes: IncomeItem[] = [],
) => {
  // Distinct Customers (calculated using sale.transactionName)
  const customerSet = new Set<string>();
  const sharedCustomerSet = new Set<string>();
  const privateCustomerSet = new Set<string>();

  let totalSalesVal = 0;
  let sharedSalesVal = 0;
  let privateSalesVal = 0;
  filteredSales.forEach((sale) => {
    if (sale.transactionName) {
      const cName = sale.transactionName.trim().toLowerCase();
      customerSet.add(cName);
      if (sale.shared === true) {
        sharedCustomerSet.add(cName);
      } else {
        privateCustomerSet.add(cName);
      }
    }

    let saleAmt = sale.total;
    if (sale.saleType === "service") {
      const paidSum = sale.installments
        ? sale.installments
            .filter((i) => i.status === "Paid")
            .reduce((sum, i) => sum + i.amount, 0)
        : 0;
      saleAmt = paidSum;
    }

    totalSalesVal += saleAmt;
    if (sale.shared === true) {
      sharedSalesVal += saleAmt;
    } else {
      privateSalesVal += saleAmt;
    }
  });

  // Custom Incomes
  let totalCustomIncomeVal = 0;
  let sharedCustomIncomeVal = 0;
  let privateCustomIncomeVal = 0;
  filteredIncomes.forEach((inc) => {
    totalCustomIncomeVal += inc.amount;
    if (inc.shared === true) {
      sharedCustomIncomeVal += inc.amount;
    } else {
      privateCustomIncomeVal += inc.amount;
    }
  });

  const totalInflowVal = totalSalesVal + totalCustomIncomeVal;
  const sharedInflowVal = sharedSalesVal + sharedCustomIncomeVal;
  const privateInflowVal = privateSalesVal + privateCustomIncomeVal;

  let totalExpensesVal = 0;
  let sharedExpensesVal = 0;
  let privateExpensesVal = 0;
  let businessExpensesVal = 0;
  let personalExpensesVal = 0;
  let sharedBusinessExpensesVal = 0;
  let sharedPersonalExpensesVal = 0;
  let privateBusinessExpensesVal = 0;
  let privatePersonalExpensesVal = 0;
  filteredExpenses.forEach((exp) => {
    totalExpensesVal += exp.amount;
    const isBusiness = exp.expenseType !== "personal";
    if (isBusiness) {
      businessExpensesVal += exp.amount;
    } else {
      personalExpensesVal += exp.amount;
    }
    if (exp.shared === true) {
      sharedExpensesVal += exp.amount;
      if (isBusiness) {
        sharedBusinessExpensesVal += exp.amount;
      } else {
        sharedPersonalExpensesVal += exp.amount;
      }
    } else {
      privateExpensesVal += exp.amount;
      if (isBusiness) {
        privateBusinessExpensesVal += exp.amount;
      } else {
        privatePersonalExpensesVal += exp.amount;
      }
    }
  });

  const revenues = totalInflowVal - totalExpensesVal;
  const sharedRevenues = sharedInflowVal - sharedExpensesVal;
  const privateRevenues = privateInflowVal - privateExpensesVal;

  const salesBreakdown = computeSalesBreakdown(filteredSales);

  return {
    customerCount: customerSet.size,
    sharedCustomerCount: sharedCustomerSet.size,
    privateCustomerCount: privateCustomerSet.size,
    totalSales: totalSalesVal,
    sharedSales: sharedSalesVal,
    privateSales: privateSalesVal,
    totalCustomIncome: totalCustomIncomeVal,
    sharedCustomIncome: sharedCustomIncomeVal,
    privateCustomIncome: privateCustomIncomeVal,
    totalInflow: totalInflowVal,
    sharedInflow: sharedInflowVal,
    privateInflow: privateInflowVal,
    totalExpenses: totalExpensesVal,
    sharedExpenses: sharedExpensesVal,
    privateExpenses: privateExpensesVal,
    businessExpenses: businessExpensesVal,
    personalExpenses: personalExpensesVal,
    sharedBusinessExpenses: sharedBusinessExpensesVal,
    sharedPersonalExpenses: sharedPersonalExpensesVal,
    privateBusinessExpenses: privateBusinessExpensesVal,
    privatePersonalExpenses: privatePersonalExpensesVal,
    revenues,
    sharedRevenues,
    privateRevenues,
    salesBreakdown,
  };
};

export default function DashboardPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const [sales, setSales] = useState<Sale[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomes, setIncomes] = useState<IncomeItem[]>([]);
  const [loadingSales, setLoadingSales] = useState(true);
  const [loadingExpenses, setLoadingExpenses] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [retryKey, setRetryKey] = useState(0);

  // Admin-only: accounts and adjustments
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [adjustments, setAdjustments] = useState<AccountAdjustment[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [loadingAdjustments, setLoadingAdjustments] = useState(true);

  // Filter State
  const [filter, setFilter] = useState<FilterType>("1y");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [granularityOverride, setGranularityOverride] = useState<{
    filterKey: string;
    value: ChartGranularity;
  } | null>(null);

  // Subscriptions
  useEffect(() => {
    if (!profile) return;

    // Sales Subscription
    let salesQuery;
    if (profile.role === "admin") {
      salesQuery = query(collection(db, "sales"), orderBy("date", "asc"));
    } else {
      salesQuery = query(
        collection(db, "sales"),
        where("shared", "==", true),
        orderBy("date", "asc"),
      );
    }

    const unsubSales = onSnapshot(
      salesQuery,
      (snapshot) => {
        const items: Sale[] = [];
        snapshot.forEach((doc) => {
          items.push({ id: doc.id, ...doc.data() } as Sale);
        });
        setSales(items);
        setLoadingSales(false);
      },
      (err) => {
        console.warn("Sales snapshot error:", err);
        setLoadError(err);
        setLoadingSales(false);
      },
    );

    // Incomes Subscription
    let incomesQuery;
    if (profile.role === "admin") {
      incomesQuery = query(collection(db, "incomes"), orderBy("date", "asc"));
    } else {
      incomesQuery = query(
        collection(db, "incomes"),
        where("shared", "==", true),
        orderBy("date", "asc"),
      );
    }

    const unsubIncomes = onSnapshot(
      incomesQuery,
      (snapshot) => {
        const items: IncomeItem[] = [];
        snapshot.forEach((doc) => {
          items.push({ id: doc.id, ...doc.data() } as IncomeItem);
        });
        setIncomes(items);
      },
      (err) => {
        console.warn("Incomes snapshot error:", err);
        setLoadError(err);
      },
    );

    // Expenses Subscription
    let expensesQuery;
    if (profile.role === "admin") {
      expensesQuery = query(collection(db, "expenses"), orderBy("date", "asc"));
    } else {
      expensesQuery = query(
        collection(db, "expenses"),
        where("shared", "==", true),
        orderBy("date", "asc"),
      );
    }

    const unsubExpenses = onSnapshot(
      expensesQuery,
      (snapshot) => {
        const items: Expense[] = [];
        snapshot.forEach((doc) => {
          items.push({ id: doc.id, ...doc.data() } as Expense);
        });
        setExpenses(items);
        setLoadingExpenses(false);
      },
      (err) => {
        console.warn("Expenses snapshot error:", err);
        setLoadError(err);
        setLoadingExpenses(false);
      },
    );

    // Admin-only: Accounts subscription
    let unsubAccounts: (() => void) | null = null;
    let unsubAdjustments: (() => void) | null = null;

    if (profile.role === "admin") {
      const accountsQuery = query(
        collection(db, "accounts"),
        orderBy("name", "asc"),
      );
      unsubAccounts = onSnapshot(
        accountsQuery,
        (snapshot) => {
          const items: Account[] = [];
          snapshot.forEach((doc) => {
            items.push({ id: doc.id, ...doc.data() } as Account);
          });
          setAccounts(items);
          setLoadingAccounts(false);
        },
        (err) => {
          console.warn("Accounts snapshot error:", err);
          setLoadError(err);
          setLoadingAccounts(false);
        },
      );

      const adjustmentsQuery = query(
        collection(db, "account_adjustments"),
        orderBy("createdAt", "desc"),
      );
      unsubAdjustments = onSnapshot(
        adjustmentsQuery,
        (snapshot) => {
          const items: AccountAdjustment[] = [];
          snapshot.forEach((doc) => {
            items.push({ id: doc.id, ...doc.data() } as AccountAdjustment);
          });
          setAdjustments(items);
          setLoadingAdjustments(false);
        },
        (err) => {
          console.warn("Adjustments snapshot error:", err);
          setLoadError(err);
          setLoadingAdjustments(false);
        },
      );
    }

    return () => {
      unsubSales();
      unsubIncomes();
      unsubExpenses();
      unsubAccounts?.();
      unsubAdjustments?.();
    };
  }, [profile, retryKey]);

  const handleRetryLoad = () => {
    setLoadError(null);
    setLoadingSales(true);
    setLoadingExpenses(true);
    if (isAdmin) {
      setLoadingAccounts(true);
      setLoadingAdjustments(true);
    }
    setRetryKey((k) => k + 1);
  };

  // Compute date boundaries
  const dateRange = useMemo(() => {
    const today = new Date();
    const start = new Date();

    if (filter === "custom") {
      const startBound = startDate ? new Date(startDate) : new Date(0);
      const endBound = endDate ? new Date(endDate) : new Date();
      // Set hours to cover the entire day
      startBound.setHours(0, 0, 0, 0);
      endBound.setHours(23, 59, 59, 999);
      return { start: startBound, end: endBound };
    }

    today.setHours(23, 59, 59, 999);

    switch (filter) {
      case "1w":
        start.setDate(today.getDate() - 7);
        break;
      case "1m":
        start.setDate(today.getDate() - 30);
        break;
      case "3m":
        start.setDate(today.getDate() - 90);
        break;
      case "1y":
        start.setDate(today.getDate() - 365);
        break;
      case "18m":
        start.setDate(today.getDate() - 540);
        break;
      case "2y":
        start.setDate(today.getDate() - 730);
        break;
      case "3y":
        start.setDate(today.getDate() - 1095);
        break;
    }
    start.setHours(0, 0, 0, 0);
    return { start, end: today };
  }, [filter, startDate, endDate]);

  // Filter lists based on date range
  const filteredData = useMemo(() => {
    const { start, end } = dateRange;

    const filteredSales = sales.filter((sale) => {
      const sDate = new Date(sale.date);
      return sDate >= start && sDate <= end;
    });

    const filteredExpenses = expenses.filter((expense) => {
      const eDate = new Date(expense.date);
      return eDate >= start && eDate <= end;
    });

    const filteredIncomes = incomes.filter((income) => {
      const iDate = new Date(income.date);
      return iDate >= start && iDate <= end;
    });

    return { filteredSales, filteredExpenses, filteredIncomes };
  }, [sales, expenses, incomes, dateRange]);

  // Compute Metrics
  const metrics = useMemo(() => {
    const { filteredSales, filteredExpenses, filteredIncomes } = filteredData;
    return computeMetrics(filteredSales, filteredExpenses, filteredIncomes);
  }, [filteredData]);

  // Filter lists based on date range for previous period
  const previousFilteredData = useMemo(() => {
    const { start, end } = dateRange;
    const durationMs = end.getTime() - start.getTime() + 1;
    const prevEnd = new Date(start.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - durationMs + 1);

    const prevFilteredSales = sales.filter((sale) => {
      const sDate = new Date(sale.date);
      return sDate >= prevStart && sDate <= prevEnd;
    });

    const prevFilteredExpenses = expenses.filter((expense) => {
      const eDate = new Date(expense.date);
      return eDate >= prevStart && eDate <= prevEnd;
    });

    const prevFilteredIncomes = incomes.filter((income) => {
      const iDate = new Date(income.date);
      return iDate >= prevStart && iDate <= prevEnd;
    });

    return { prevFilteredSales, prevFilteredExpenses, prevFilteredIncomes };
  }, [sales, expenses, incomes, dateRange]);

  // Compute Previous Metrics
  const prevMetrics = useMemo(() => {
    const { prevFilteredSales, prevFilteredExpenses, prevFilteredIncomes } =
      previousFilteredData;
    return computeMetrics(
      prevFilteredSales,
      prevFilteredExpenses,
      prevFilteredIncomes,
    );
  }, [previousFilteredData]);

  const showCompare =
    filter !== "custom" || (startDate !== "" && endDate !== "");

  const currentProfitMargin = computeProfitMarginPercent(
    metrics.revenues,
    metrics.totalInflow || metrics.totalSales
  );
  const previousProfitMargin = computeProfitMarginPercent(
    prevMetrics.revenues,
    prevMetrics.totalInflow || prevMetrics.totalSales
  );
  const profitMarginDelta =
    currentProfitMargin !== null && previousProfitMargin !== null
      ? currentProfitMargin - previousProfitMargin
      : null;

  const filterKey = `${filter}|${startDate}|${endDate}`;
  const defaultGranularity = useMemo(
    () => getDefaultChartGranularity(dateRange.start, dateRange.end, filter),
    [dateRange, filter]
  );
  const chartGranularity: ChartGranularity =
    granularityOverride?.filterKey === filterKey
      ? granularityOverride.value
      : defaultGranularity;

  const includeYearInChartLabel = useMemo(() => {
    const startYear = dateRange.start.getFullYear();
    const endYear = dateRange.end.getFullYear();
    return startYear !== endYear || chartGranularity === "monthly";
  }, [dateRange, chartGranularity]);

  const formatChartLabel = React.useCallback(
    (label: unknown) =>
      typeof label === "string"
        ? formatPeriodBucketLabel(
            label,
            chartGranularity,
            includeYearInChartLabel
          )
        : String(label ?? ""),
    [chartGranularity, includeYearInChartLabel]
  );

  // Format chart data by day or month (zero-filled months, cross-month paid installments)
  const chartData = useMemo(
    () =>
      buildRevenueTrendData(
        sales,
        expenses,
        incomes,
        dateRange.start,
        dateRange.end,
        chartGranularity
      ),
    [sales, expenses, incomes, dateRange, chartGranularity]
  );

  // User dashboard analytics
  const quickMetrics = useMemo(
    () => computeQuickMetrics(filteredData.filteredSales, metrics.salesBreakdown),
    [filteredData.filteredSales, metrics.salesBreakdown]
  );

  const pendingInstallments = useMemo(
    () => computePendingInstallments(filteredData.filteredSales),
    [filteredData.filteredSales]
  );

  const channelBreakdown = useMemo(
    () => computeChannelBreakdown(filteredData.filteredSales),
    [filteredData.filteredSales]
  );

  const expenseBreakdown = useMemo(
    () => computeExpenseBreakdown(filteredData.filteredExpenses, 5),
    [filteredData.filteredExpenses]
  );

  const recentActivity = useMemo(
    () =>
      buildRecentActivity(
        filteredData.filteredSales,
        filteredData.filteredIncomes,
        filteredData.filteredExpenses,
        10
      ),
    [filteredData]
  );

  // Admin-only: total available balance from all accounts
  const totalAvailableBalance = useMemo(() => {
    return accounts.reduce((sum, acc) => sum + (acc.currentBalance || 0), 0);
  }, [accounts]);

  // Admin-only: total external adjustments (cash-in minus cash-out)
  const totalAdjustments = useMemo(() => {
    return adjustments.reduce((sum, adj) => {
      return sum + (adj.type === "in" ? adj.amount : -adj.amount);
    }, 0);
  }, [adjustments]);

  const totalAdjustmentCashIn = useMemo(() => {
    return adjustments.reduce((sum, adj) => {
      return sum + (adj.type === "in" ? adj.amount : 0);
    }, 0);
  }, [adjustments]);

  const totalAdjustmentCashOut = useMemo(() => {
    return adjustments.reduce((sum, adj) => {
      return sum + (adj.type === "out" ? adj.amount : 0);
    }, 0);
  }, [adjustments]);

  const loading =
    loadingSales ||
    loadingExpenses ||
    (isAdmin && (loadingAccounts || loadingAdjustments));

  return (
    <NavLayout>
      <div className="space-y-6">
        {/* Top bar with filter */}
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
              onValueChange={(val: FilterType) => setFilter(val)}
            >
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Select period" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1w">Last 7 Days</SelectItem>
                <SelectItem value="1m">Last 30 Days</SelectItem>
                <SelectItem value="3m">Last 90 Days</SelectItem>
                <SelectItem value="1y">Last 1 Year</SelectItem>
                <SelectItem value="18m">Last 1.5 Years</SelectItem>
                <SelectItem value="2y">Last 2 Years</SelectItem>
                <SelectItem value="3y">Last 3 Years</SelectItem>
                <SelectItem value="custom">Custom Date</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-24">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : loadError !== null &&
          sales.length === 0 &&
          expenses.length === 0 &&
          incomes.length === 0 ? (
          <Card className="border-border shadow-sm">
            <DataErrorState
              error={loadError}
              context="dashboard data"
              variant="inline"
              onRetry={handleRetryLoad}
              retrying={loading}
              className="py-16"
            />
          </Card>
        ) : (
          <>
            {loadError !== null && (
              <DataErrorState
                error={loadError}
                context="some dashboard data"
                variant="banner"
                onRetry={handleRetryLoad}
                retrying={loading}
                onDismiss={() => setLoadError(null)}
              />
            )}
            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-border shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium font-sans">
                    Total Inflow
                  </CardTitle>
                  <TrendingUp className="h-4 w-4 text-green-500" />
                </CardHeader>
                <CardContent className="space-y-1.5">
                  <div className="flex flex-col items-baseline gap-2">
                    <span className="text-2xl font-bold font-sans">
                      Ks{" "}
                      {(
                        metrics.totalInflow || metrics.totalSales
                      ).toLocaleString()}
                    </span>
                    {showCompare && (
                      <CompareBadge
                        current={metrics.totalInflow || metrics.totalSales}
                        previous={
                          prevMetrics.totalInflow || prevMetrics.totalSales
                        }
                        isCurrency={true}
                        isExpense={false}
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground font-sans">
                    <span>Sales: Ks {metrics.totalSales.toLocaleString()}</span>
                    {metrics.totalCustomIncome > 0 && (
                      <span>
                        · Other income: Ks {metrics.totalCustomIncome.toLocaleString()}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium font-sans">
                    Total Expenses
                  </CardTitle>
                  <Wallet className="h-4 w-4 text-red-500" />
                </CardHeader>
                <CardContent className="space-y-1.5">
                  <div className="flex flex-col items-baseline gap-2">
                    <span className="text-2xl font-bold font-sans">
                      Ks {metrics.totalExpenses.toLocaleString()}
                    </span>
                    {showCompare && (
                      <CompareBadge
                        current={metrics.totalExpenses}
                        previous={prevMetrics.totalExpenses}
                        isCurrency={true}
                        isExpense={true}
                      />
                    )}
                  </div>
                  <div className="flex items-center flex-wrap gap-3 text-xs text-muted-foreground font-sans">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-blue-500 inline-block" />
                      Business: Ks {metrics.businessExpenses.toLocaleString()}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-amber-500 inline-block" />
                      Personal: Ks {metrics.personalExpenses.toLocaleString()}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium font-sans">
                    Net Profit
                  </CardTitle>
                  <Coins
                    className={`h-4 w-4 ${metrics.revenues >= 0 ? "text-green-500" : "text-red-500"}`}
                  />
                </CardHeader>
                <CardContent className="space-y-1.5">
                  <div className="flex flex-col items-baseline gap-2">
                    <span className="text-2xl font-bold font-sans">
                      Ks {metrics.revenues.toLocaleString()}
                    </span>
                    {showCompare && (
                      <CompareBadge
                        current={metrics.revenues}
                        previous={prevMetrics.revenues}
                        isCurrency={true}
                        isExpense={false}
                      />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground font-sans">
                    Total inflow minus expenses
                  </p>
                </CardContent>
              </Card>

              {profile?.role === "admin" ? (
                <Card className="border-border shadow-sm">
                  <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium font-sans">
                      Available Balance
                    </CardTitle>
                    <Banknote className="h-4 w-4 text-emerald-500" />
                  </CardHeader>
                  <CardContent className="space-y-1.5">
                    <div className="flex flex-col items-baseline gap-2">
                      <span className="text-2xl font-bold font-sans">
                        Ks {totalAvailableBalance.toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground font-sans">
                      Across all accounts
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <Card className="border-border shadow-sm">
                  <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium font-sans">
                      Profit Margin
                    </CardTitle>
                    <Percent
                      className={`h-4 w-4 ${
                        currentProfitMargin === null
                          ? "text-muted-foreground"
                          : currentProfitMargin >= 0
                            ? "text-emerald-500"
                            : "text-rose-500"
                      }`}
                    />
                  </CardHeader>
                  <CardContent className="space-y-1.5">
                    <div className="flex flex-col items-baseline gap-2">
                      <span
                        className={`text-2xl font-bold font-sans tabular-nums ${
                          currentProfitMargin === null
                            ? "text-muted-foreground"
                            : currentProfitMargin >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {currentProfitMargin !== null
                          ? `${currentProfitMargin.toFixed(1)}%`
                          : "—"}
                      </span>
                      {showCompare && profitMarginDelta !== null && (
                        <span
                          className={`inline-flex items-center gap-0.5 text-xs font-medium tabular-nums ${
                            profitMarginDelta === 0
                              ? "text-muted-foreground"
                              : profitMarginDelta > 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {profitMarginDelta > 0 ? (
                            <ArrowUp className="h-3 w-3 sm:h-3.5 sm:w-3.5 stroke-[2.5]" />
                          ) : profitMarginDelta < 0 ? (
                            <ArrowDown className="h-3 w-3 sm:h-3.5 sm:w-3.5 stroke-[2.5]" />
                          ) : null}
                          <span>
                            {profitMarginDelta > 0 ? "+" : ""}
                            {profitMarginDelta.toFixed(1)}% pts
                          </span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground font-sans">
                      Net profit ÷ total inflow
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Admin-only Detailed Breakdown Grid */}
            {profile?.role === "admin" && (
              <div className="space-y-2 mt-4">
                <div className="flex items-center gap-2 px-1">
                  <span className="text-xs text-muted-foreground tracking-wider font-sans">
                    Admin Details (Public vs Personal)
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  {/* Shared Sales (Mobile order-1, Desktop lg:order-1) */}
                  <Card className="col-span-1 order-1 lg:order-1 border-border shadow-sm bg-muted/10">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                      <div className="flex items-center gap-1.5">
                        <CardTitle className="text-xs font-medium font-sans text-muted-foreground">
                          Public Sales
                        </CardTitle>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1">
                      <div className="flex flex-col items-baseline gap-2">
                        <span className="text-lg font-bold font-sans">
                          Ks {metrics.sharedSales.toLocaleString()}
                        </span>
                        {showCompare && (
                          <CompareBadge
                            current={metrics.sharedSales}
                            previous={prevMetrics.sharedSales}
                            isCurrency={true}
                            isExpense={false}
                          />
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground font-sans font-normal">
                        Visible to all users
                      </p>
                    </CardContent>
                  </Card>

                  {/* Private Sales (Mobile order-2, Desktop lg:order-5) */}
                  <Card className="col-span-1 order-2 lg:order-5 border-border shadow-sm bg-muted/10">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                      <div className="flex items-center gap-1.5">
                        <CardTitle className="text-xs font-medium font-sans text-muted-foreground">
                          Personal Sales
                        </CardTitle>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1">
                      <div className="flex flex-col items-baseline gap-2">
                        <span className="text-lg font-bold font-sans">
                          Ks {metrics.privateSales.toLocaleString()}
                        </span>
                        {showCompare && (
                          <CompareBadge
                            current={metrics.privateSales}
                            previous={prevMetrics.privateSales}
                            isCurrency={true}
                            isExpense={false}
                          />
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground font-sans font-normal">
                        Private to owner
                      </p>
                    </CardContent>
                  </Card>

                  {/* Shared Expenses (Mobile order-3, Desktop lg:order-2) */}
                  <Card className="col-span-1 order-3 lg:order-2 border-border shadow-sm bg-muted/10">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                      <div className="flex items-center gap-1.5">
                        <CardTitle className="text-xs font-medium font-sans text-muted-foreground">
                          Public Expenses
                        </CardTitle>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1">
                      <div className="flex flex-col items-baseline gap-2">
                        <span className="text-lg font-bold font-sans">
                          Ks {metrics.sharedExpenses.toLocaleString()}
                        </span>
                        {showCompare && (
                          <CompareBadge
                            current={metrics.sharedExpenses}
                            previous={prevMetrics.sharedExpenses}
                            isCurrency={true}
                            isExpense={true}
                          />
                        )}
                      </div>
                      <div className="mt-2 flex items-center flex-wrap gap-2 text-xs text-muted-foreground font-sans">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-blue-500 inline-block" />
                          Biz: Ks{" "}
                          {metrics.sharedBusinessExpenses.toLocaleString()}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-500 inline-block" />
                          Pers: Ks{" "}
                          {metrics.sharedPersonalExpenses.toLocaleString()}
                        </span>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Private Expenses (Mobile order-4, Desktop lg:order-6) */}
                  <Card className="col-span-1 order-4 lg:order-6 border-border shadow-sm bg-muted/10">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                      <div className="flex items-center gap-1.5">
                        <CardTitle className="text-xs font-medium font-sans text-muted-foreground">
                          Personal Expenses
                        </CardTitle>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1">
                      <div className="flex flex-col items-baseline gap-2">
                        <span className="text-lg font-bold font-sans">
                          Ks {metrics.privateExpenses.toLocaleString()}
                        </span>
                        {showCompare && (
                          <CompareBadge
                            current={metrics.privateExpenses}
                            previous={prevMetrics.privateExpenses}
                            isCurrency={true}
                            isExpense={true}
                          />
                        )}
                      </div>
                      <div className="mt-2 flex items-center flex-wrap gap-2 text-xs text-muted-foreground font-sans">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-blue-500 inline-block" />
                          Biz: Ks{" "}
                          {metrics.privateBusinessExpenses.toLocaleString()}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-500 inline-block" />
                          Pers: Ks{" "}
                          {metrics.privatePersonalExpenses.toLocaleString()}
                        </span>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Shared Revenues (Mobile order-5, Desktop lg:order-3) */}
                  <Card className="col-span-1 order-5 lg:order-3 border-border shadow-sm bg-muted/10">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                      <div className="flex items-center gap-1.5">
                        <CardTitle className="text-xs font-medium font-sans text-muted-foreground">
                          Public Net Profit
                        </CardTitle>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1">
                      <div className="flex flex-col items-baseline gap-2">
                        <span className="text-lg font-bold font-sans">
                          Ks {metrics.sharedRevenues.toLocaleString()}
                        </span>
                        {showCompare && (
                          <CompareBadge
                            current={metrics.sharedRevenues}
                            previous={prevMetrics.sharedRevenues}
                            isCurrency={true}
                            isExpense={false}
                          />
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground font-sans font-normal">
                        Public sales minus spends
                      </p>
                    </CardContent>
                  </Card>

                  {/* Private Revenues (Mobile order-6, Desktop lg:order-7) */}
                  <Card className="col-span-1 order-6 lg:order-7 border-border shadow-sm bg-muted/10">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                      <div className="flex items-center gap-1.5">
                        <CardTitle className="text-xs font-medium font-sans text-muted-foreground">
                          Personal Net Profit (Remaining Balance)
                        </CardTitle>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1">
                      <div className="flex flex-col items-baseline gap-2">
                        <span className="text-lg font-bold font-sans">
                          Ks {metrics.privateRevenues.toLocaleString()}
                        </span>
                        {showCompare && (
                          <CompareBadge
                            current={metrics.privateRevenues}
                            previous={prevMetrics.privateRevenues}
                            isCurrency={true}
                            isExpense={false}
                          />
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground font-sans font-normal">
                        Personal sales minus spends
                      </p>
                    </CardContent>
                  </Card>

                  {/* Hidden vs Visible Ratio (Mobile order-7, Desktop lg:order-4) */}
                  <Card className="col-span-1 order-7 lg:order-4 border-border shadow-sm bg-muted/10">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                      <div className="flex items-center gap-1.5">
                        <CardTitle className="text-xs font-medium font-sans text-muted-foreground">
                          Public vs Hidden Ratio
                        </CardTitle>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5">
                          <Eye className="h-3.5 w-3.5 text-emerald-500" />
                          <span className="text-lg font-bold font-sans">
                            {metrics.sharedCustomerCount}
                          </span>
                        </div>
                        <span className="text-muted-foreground font-sans text-sm">
                          :
                        </span>
                        <div className="flex items-center gap-1.5">
                          <EyeOff className="h-3.5 w-3.5 text-rose-400" />
                          <span className="text-lg font-bold font-sans">
                            {metrics.privateCustomerCount}
                          </span>
                        </div>
                      </div>
                      <p className="text-[10px] text-muted-foreground font-sans font-normal">
                        Public vs Hidden customer records
                      </p>
                    </CardContent>
                  </Card>

                  {/* Total Adjustments / External Cash-in (Mobile order-8, Desktop lg:order-8) */}
                  <Card className="col-span-1 order-8 lg:order-8 border-border shadow-sm bg-muted/10">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                      <div className="flex items-center gap-1.5">
                        <CardTitle className="text-xs font-medium font-sans text-muted-foreground">
                          Total Adjustments / External Cash-in
                        </CardTitle>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1">
                      <div className="flex flex-col items-baseline gap-2">
                        <span
                          className={`text-lg font-bold font-sans ${totalAdjustments >= 0 ? "text-emerald-600" : "text-rose-600"}`}
                        >
                          {totalAdjustments >= 0 ? "+" : ""}Ks{" "}
                          {totalAdjustments.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground font-sans">
                        <span className="inline-flex items-center gap-1">
                          <ArrowUpRight className="h-3 w-3 text-emerald-500" />
                          In: Ks {totalAdjustmentCashIn.toLocaleString()}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <ArrowDown className="h-3 w-3 text-rose-500" />
                          Out: Ks {totalAdjustmentCashOut.toLocaleString()}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}

            {/* User-only Quick Metrics & Public Sales Breakdown by Product & Service */}
            {!isAdmin && (
              <div className="space-y-6 mt-4">
                <QuickMetricsStrip metrics={quickMetrics} />

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {/* Products (Public Sales) */}
                  <Card className="border-border shadow-sm overflow-hidden">
                    <CardHeader className="pb-3 flex flex-row items-start justify-between space-y-0">
                      <div>
                        <CardTitle className="text-md font-sans">
                          Products Revenue
                        </CardTitle>
                        <CardDescription className="text-xs font-sans">
                          Public sales income earned per product.
                        </CardDescription>
                      </div>
                      <Badge
                        variant="outline"
                        className="border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400 font-sans text-xs tabular-nums"
                      >
                        Ks{" "}
                        {metrics.salesBreakdown.totalProductNet.toLocaleString()}
                      </Badge>
                    </CardHeader>
                    <CardContent className="p-0">
                      {metrics.salesBreakdown.products.length === 0 ? (
                        <div className="flex h-[160px] items-center justify-center text-muted-foreground text-sm font-sans px-4">
                          No public product sales in this period.
                        </div>
                      ) : (
                        <>
                          <div className="max-h-[320px] overflow-y-auto overflow-x-auto">
                            <Table>
                              <TableHeader>
                                <TableRow className="bg-muted/30 hover:bg-muted/30">
                                  <TableHead className="text-xs">
                                    Product
                                  </TableHead>
                                  <TableHead className="text-center text-xs w-[72px]">
                                    Qty
                                  </TableHead>
                                  <TableHead className="text-right text-xs">
                                    Revenue (Ks)
                                  </TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {metrics.salesBreakdown.products.map((p) => (
                                  <TableRow key={p.key}>
                                    <TableCell className="font-medium max-w-[200px] truncate">
                                      {p.name}
                                    </TableCell>
                                    <TableCell className="text-center tabular-nums text-muted-foreground">
                                      {p.quantity}
                                    </TableCell>
                                    <TableCell className="text-right font-semibold tabular-nums">
                                      Ks {p.revenue.toLocaleString()}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                          <div className="border-t border-border bg-muted/20 px-4 py-3 space-y-1 text-xs font-sans">
                            <div className="flex justify-between text-muted-foreground">
                              <span>
                                Subtotal (
                                {metrics.salesBreakdown.totalProductQty} qty)
                              </span>
                              <span className="tabular-nums">
                                Ks{" "}
                                {metrics.salesBreakdown.totalProductGross.toLocaleString()}
                              </span>
                            </div>
                            {metrics.salesBreakdown.totalProductDiscount >
                              0 && (
                              <div className="flex justify-between text-destructive">
                                <span>Discounts</span>
                                <span className="tabular-nums">
                                  -Ks{" "}
                                  {metrics.salesBreakdown.totalProductDiscount.toLocaleString()}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between font-semibold text-sm text-foreground pt-1 border-t border-border/60">
                              <span>Net Product Revenue</span>
                              <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                                Ks{" "}
                                {metrics.salesBreakdown.totalProductNet.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>

                  {/* Services (Public Sales) */}
                  <Card className="border-border shadow-sm overflow-hidden">
                    <CardHeader className="pb-3 flex flex-row items-start justify-between space-y-0">
                      <div>
                        <CardTitle className="text-md font-sans">
                          Services Revenue
                        </CardTitle>
                        <CardDescription className="text-xs font-sans">
                          Collected installments vs pending balances per
                          service.
                        </CardDescription>
                      </div>
                      <Badge
                        variant="outline"
                        className="border-purple-500/20 bg-purple-500/10 text-purple-700 dark:text-purple-400 font-sans text-xs tabular-nums"
                      >
                        Ks{" "}
                        {metrics.salesBreakdown.totalServiceCollected.toLocaleString()}
                      </Badge>
                    </CardHeader>
                    <CardContent className="p-0">
                      {metrics.salesBreakdown.services.length === 0 ? (
                        <div className="flex h-[160px] items-center justify-center text-muted-foreground text-sm font-sans px-4">
                          No public service sales in this period.
                        </div>
                      ) : (
                        <>
                          <div className="max-h-[320px] overflow-y-auto overflow-x-auto">
                            <Table className="min-w-[520px]">
                              <TableHeader>
                                <TableRow className="bg-muted/30 hover:bg-muted/30">
                                  <TableHead className="text-xs pl-4 pr-6 min-w-[200px]">
                                    Service
                                  </TableHead>
                                  <TableHead className="text-center text-xs px-4 w-[80px] whitespace-nowrap">
                                    Orders
                                  </TableHead>
                                  <TableHead className="text-right text-xs px-4 whitespace-nowrap">
                                    Collected (Ks)
                                  </TableHead>
                                  <TableHead className="text-right text-xs pl-4 pr-4 whitespace-nowrap">
                                    Pending (Ks)
                                  </TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {metrics.salesBreakdown.services.map((s) => (
                                  <TableRow key={s.key}>
                                    <TableCell className="pl-4 pr-6 min-w-[200px]">
                                      <div className="font-medium truncate max-w-[220px]">
                                        {s.name}
                                      </div>
                                      <div className="text-[11px] text-muted-foreground tabular-nums mt-0.5 whitespace-nowrap">
                                        {s.serviceType} · Total Ks{" "}
                                        {s.contractTotal.toLocaleString()}
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-center px-4 tabular-nums text-muted-foreground whitespace-nowrap">
                                      {s.orders}
                                    </TableCell>
                                    <TableCell className="text-right px-4 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                      Ks {s.collected.toLocaleString()}
                                    </TableCell>
                                    <TableCell className="text-right pl-4 pr-4 tabular-nums whitespace-nowrap">
                                      {s.pending > 0 ? (
                                        <span className="font-medium text-amber-600 dark:text-amber-400">
                                          Ks {s.pending.toLocaleString()}
                                        </span>
                                      ) : (
                                        <span className="text-muted-foreground text-xs">
                                          —
                                        </span>
                                      )}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                          <div className="border-t border-border bg-muted/20 px-4 py-3 space-y-1 text-xs font-sans">
                            <div className="flex justify-between text-muted-foreground">
                              <span>
                                Contract Total (
                                {metrics.salesBreakdown.totalServiceOrders}{" "}
                                {metrics.salesBreakdown.totalServiceOrders === 1
                                  ? "order"
                                  : "orders"}
                                )
                              </span>
                              <span className="tabular-nums">
                                Ks{" "}
                                {metrics.salesBreakdown.totalServiceContract.toLocaleString()}
                              </span>
                            </div>
                            {metrics.salesBreakdown.totalServicePending > 0 && (
                              <div className="flex justify-between text-amber-600 dark:text-amber-400">
                                <span>Pending Installments</span>
                                <span className="tabular-nums">
                                  Ks{" "}
                                  {metrics.salesBreakdown.totalServicePending.toLocaleString()}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between font-semibold text-sm text-foreground pt-1 border-t border-border/60">
                              <span>Total Collected</span>
                              <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                                Ks{" "}
                                {metrics.salesBreakdown.totalServiceCollected.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}

            {/* Chart and Breakdown Grid */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Upgraded Cash Flow Chart (Daily | Monthly + Net Profit line) */}
              <RevenueTrendCard
                data={chartData}
                granularity={chartGranularity}
                onGranularityChange={(next) =>
                  setGranularityOverride({ filterKey, value: next })
                }
                includeYearInLabel={includeYearInChartLabel}
                className="lg:col-span-2"
              />

              {profile?.role === "admin" ? (
                /* Admin: Separated Sales Breakdown (Products vs Services) */
                <Card className="border-border shadow-sm overflow-hidden flex flex-col">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-md font-sans">
                      Sales Breakdown
                    </CardTitle>
                    <CardDescription className="text-xs font-sans font-normal">
                      Products and installment-based services shown separately.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-0 flex-1 flex flex-col">
                    <Tabs
                      defaultValue="products"
                      className="w-full flex-1 flex flex-col"
                    >
                      <div className="px-4 pb-3">
                        <TabsList className="grid grid-cols-2 w-full">
                          <TabsTrigger value="products" className="text-xs">
                            Products ({metrics.salesBreakdown.products.length})
                          </TabsTrigger>
                          <TabsTrigger value="services" className="text-xs">
                            Services ({metrics.salesBreakdown.services.length})
                          </TabsTrigger>
                        </TabsList>
                      </div>

                      <TabsContent
                        value="products"
                        className="mt-0 flex-1 flex flex-col"
                      >
                        {metrics.salesBreakdown.products.length === 0 ? (
                          <div className="flex h-[180px] items-center justify-center text-muted-foreground text-sm font-sans px-4">
                            No products sold in this period.
                          </div>
                        ) : (
                          <>
                            <div className="max-h-[220px] overflow-y-auto overflow-x-auto flex-1">
                              <Table>
                                <TableHeader>
                                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                                    <TableHead className="text-xs">
                                      Product
                                    </TableHead>
                                    <TableHead className="text-center text-xs w-[56px]">
                                      Qty
                                    </TableHead>
                                    <TableHead className="text-right text-xs">
                                      Revenue
                                    </TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {metrics.salesBreakdown.products.map((p) => (
                                    <TableRow key={p.key}>
                                      <TableCell className="font-medium max-w-[140px] truncate text-xs">
                                        {p.name}
                                      </TableCell>
                                      <TableCell className="text-center font-sans text-xs tabular-nums text-muted-foreground">
                                        {p.quantity}
                                      </TableCell>
                                      <TableCell className="text-right font-semibold font-sans text-xs tabular-nums">
                                        Ks {p.revenue.toLocaleString()}
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </div>
                            <div className="border-t border-border bg-muted/20 px-4 py-2.5 text-xs font-sans space-y-0.5">
                              {metrics.salesBreakdown.totalProductDiscount >
                                0 && (
                                <div className="flex justify-between text-destructive">
                                  <span>Discounts</span>
                                  <span className="tabular-nums">
                                    -Ks{" "}
                                    {metrics.salesBreakdown.totalProductDiscount.toLocaleString()}
                                  </span>
                                </div>
                              )}
                              <div className="flex justify-between font-semibold text-foreground">
                                <span>Net Total</span>
                                <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                                  Ks{" "}
                                  {metrics.salesBreakdown.totalProductNet.toLocaleString()}
                                </span>
                              </div>
                            </div>
                          </>
                        )}
                      </TabsContent>

                      <TabsContent
                        value="services"
                        className="mt-0 flex-1 flex flex-col"
                      >
                        {metrics.salesBreakdown.services.length === 0 ? (
                          <div className="flex h-[180px] items-center justify-center text-muted-foreground text-sm font-sans px-4">
                            No services sold in this period.
                          </div>
                        ) : (
                          <>
                            <div className="max-h-[220px] overflow-y-auto overflow-x-auto flex-1">
                              <Table>
                                <TableHeader>
                                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                                    <TableHead className="text-xs">
                                      Service
                                    </TableHead>
                                    <TableHead className="text-center text-xs w-[56px]">
                                      Orders
                                    </TableHead>
                                    <TableHead className="text-right text-xs">
                                      Collected
                                    </TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {metrics.salesBreakdown.services.map((s) => (
                                    <TableRow key={s.key}>
                                      <TableCell className="max-w-[140px]">
                                        <div className="font-medium truncate text-xs">
                                          {s.name}
                                        </div>
                                        {s.pending > 0 && (
                                          <div className="text-[10px] text-amber-600 dark:text-amber-400 tabular-nums">
                                            Pending Ks{" "}
                                            {s.pending.toLocaleString()}
                                          </div>
                                        )}
                                      </TableCell>
                                      <TableCell className="text-center font-sans text-xs tabular-nums text-muted-foreground">
                                        {s.orders}
                                      </TableCell>
                                      <TableCell className="text-right font-semibold font-sans text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                                        Ks {s.collected.toLocaleString()}
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </div>
                            <div className="border-t border-border bg-muted/20 px-4 py-2.5 text-xs font-sans space-y-0.5">
                              {metrics.salesBreakdown.totalServicePending >
                                0 && (
                                <div className="flex justify-between text-amber-600 dark:text-amber-400">
                                  <span>Pending</span>
                                  <span className="tabular-nums">
                                    Ks{" "}
                                    {metrics.salesBreakdown.totalServicePending.toLocaleString()}
                                  </span>
                                </div>
                              )}
                              <div className="flex justify-between font-semibold text-foreground">
                                <span>Collected</span>
                                <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                                  Ks{" "}
                                  {metrics.salesBreakdown.totalServiceCollected.toLocaleString()}
                                </span>
                              </div>
                            </div>
                          </>
                        )}
                      </TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>
              ) : (
                /* User: Revenue Share Chart (Products vs Services) */
                <Card className="border-border shadow-sm">
                  <CardHeader>
                    <CardTitle className="text-md font-sans">
                      Revenue Share
                    </CardTitle>
                    <CardDescription className="text-xs font-sans font-normal">
                      Collected public sales: Products vs Services.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="h-[300px]">
                    {metrics.salesBreakdown.totalProductNet === 0 &&
                    metrics.salesBreakdown.totalServiceCollected === 0 ? (
                      <div className="flex h-full items-center justify-center text-muted-foreground text-sm font-sans">
                        No public sales in this period.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={[
                              {
                                name: "Products",
                                value: metrics.salesBreakdown.totalProductNet,
                              },
                              {
                                name: "Services",
                                value:
                                  metrics.salesBreakdown.totalServiceCollected,
                              },
                            ].filter((d) => d.value > 0)}
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={90}
                            paddingAngle={4}
                            dataKey="value"
                            label={({ name, percent }) =>
                              `${name} ${((percent ?? 0) * 100).toFixed(1)}%`
                            }
                            labelLine={false}
                          >
                            {[
                              {
                                name: "Products",
                                value: metrics.salesBreakdown.totalProductNet,
                                color: "#3B82F6",
                              },
                              {
                                name: "Services",
                                value:
                                  metrics.salesBreakdown.totalServiceCollected,
                                color: "#8B5CF6",
                              },
                            ]
                              .filter((d) => d.value > 0)
                              .map((entry) => (
                                <Cell key={entry.name} fill={entry.color} />
                              ))}
                          </Pie>
                          <Tooltip
                            formatter={(value) => [
                              `Ks ${Number(value).toLocaleString()}`,
                            ]}
                            contentStyle={{
                              background: "#FFFFFF",
                              border: "1px solid #E2E8F0",
                            }}
                          />
                          <Legend
                            wrapperStyle={{ fontSize: 12 }}
                            formatter={(value) => (
                              <span className="font-sans text-sm">{value}</span>
                            )}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            {/* User-only Extended Reports, Channels, Expenses & Recent Activity */}
            {!isAdmin && (
              <div className="space-y-6">
                <PendingInstallmentsCard rows={pendingInstallments} />

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <SalesByChannelCard items={channelBreakdown} />
                  <ExpenseBreakdownCard
                    summary={expenseBreakdown}
                    showTopExpenses={true}
                  />
                </div>

                <RecentActivityCard items={recentActivity} />
              </div>
            )}

            {/* Admin-only Detailed Analytics Charts */}
            {isAdmin && (
              <div className="space-y-4 mt-6">
                <div className="flex items-center gap-2 px-1">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider font-sans">
                    Admin Analytics (Trends)
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {/* Shared Sale vs Private Sale Line Chart */}
                  <Card className="border-border shadow-sm">
                    <CardHeader>
                      <CardTitle className="text-md font-sans">
                        Public Sales vs Personal Sales
                      </CardTitle>
                      <CardDescription className="text-xs font-sans">
                        Daily breakdown of public vs personal sales.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="h-[300px] pl-0">
                      {chartData.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-muted-foreground text-sm font-sans">
                          No data to chart.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={chartData}>
                            <XAxis
                              dataKey="date"
                              stroke="#888888"
                              fontSize={11}
                              tickLine={false}
                              axisLine={false}
                              tickFormatter={formatChartLabel}
                            />
                            <YAxis
                              stroke="#888888"
                              fontSize={11}
                              tickLine={false}
                              axisLine={false}
                              tickFormatter={(value) =>
                                `Ks ${value.toLocaleString()}`
                              }
                            />
                            <Tooltip
                              formatter={(value) => [
                                `Ks ${Number(value).toLocaleString()}`,
                              ]}
                              labelFormatter={formatChartLabel}
                              contentStyle={{
                                background: "#FFFFFF",
                                border: "1px solid #E2E8F0",
                              }}
                            />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            <Line
                              type="monotone"
                              dataKey="sharedSales"
                              name="Public Sales"
                              stroke="#10B981"
                              strokeWidth={2}
                              activeDot={{ r: 6 }}
                              dot={{ r: 3 }}
                            />
                            <Line
                              type="monotone"
                              dataKey="privateSales"
                              name="Personal Sales"
                              stroke="#F59E0B"
                              strokeWidth={2}
                              activeDot={{ r: 6 }}
                              dot={{ r: 3 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      )}
                    </CardContent>
                  </Card>

                  {/* Shared Sale vs Shared Expenses Line Chart */}
                  <Card className="border-border shadow-sm">
                    <CardHeader>
                      <CardTitle className="text-md font-sans">
                        Public Sales vs Expenses
                      </CardTitle>
                      <CardDescription className="text-xs font-sans">
                        Daily comparison of public sales against public
                        expenditures.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="h-[300px] pl-0">
                      {chartData.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-muted-foreground text-sm font-sans">
                          No data to chart.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={chartData}>
                            <XAxis
                              dataKey="date"
                              stroke="#888888"
                              fontSize={11}
                              tickLine={false}
                              axisLine={false}
                              tickFormatter={formatChartLabel}
                            />
                            <YAxis
                              stroke="#888888"
                              fontSize={11}
                              tickLine={false}
                              axisLine={false}
                              tickFormatter={(value) =>
                                `Ks ${value.toLocaleString()}`
                              }
                            />
                            <Tooltip
                              formatter={(value) => [
                                `Ks ${Number(value).toLocaleString()}`,
                              ]}
                              labelFormatter={formatChartLabel}
                              contentStyle={{
                                background: "#FFFFFF",
                                border: "1px solid #E2E8F0",
                              }}
                            />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            <Line
                              type="monotone"
                              dataKey="sharedSales"
                              name="Public Sales"
                              stroke="#10B981"
                              strokeWidth={2}
                              activeDot={{ r: 6 }}
                              dot={{ r: 3 }}
                            />
                            <Line
                              type="monotone"
                              dataKey="sharedExpenses"
                              name="Public Expenses"
                              stroke="#EF4444"
                              strokeWidth={2}
                              activeDot={{ r: 6 }}
                              dot={{ r: 3 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      )}
                    </CardContent>
                  </Card>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {/* Personal Sales vs Personal Expenses Line Chart */}
                  <Card className="border-border shadow-sm">
                    <CardHeader>
                      <CardTitle className="text-md font-sans">
                        Personal Sales vs Expenses
                      </CardTitle>
                      <CardDescription className="text-xs font-sans">
                        Daily breakdown of personal (hidden) sales against
                        expenses.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="h-[300px] pl-0">
                      {chartData.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-muted-foreground text-sm font-sans">
                          No data to chart.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={chartData}>
                            <XAxis
                              dataKey="date"
                              stroke="#888888"
                              fontSize={11}
                              tickLine={false}
                              axisLine={false}
                              tickFormatter={formatChartLabel}
                            />
                            <YAxis
                              stroke="#888888"
                              fontSize={11}
                              tickLine={false}
                              axisLine={false}
                              tickFormatter={(value) =>
                                `Ks ${value.toLocaleString()}`
                              }
                            />
                            <Tooltip
                              formatter={(value) => [
                                `Ks ${Number(value).toLocaleString()}`,
                              ]}
                              labelFormatter={formatChartLabel}
                              contentStyle={{
                                background: "#FFFFFF",
                                border: "1px solid #E2E8F0",
                              }}
                            />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            <Line
                              type="monotone"
                              dataKey="privateSales"
                              name="Personal Sales"
                              stroke="#F59E0B"
                              strokeWidth={2}
                              activeDot={{ r: 6 }}
                              dot={{ r: 3 }}
                            />
                            <Line
                              type="monotone"
                              dataKey="privateExpenses"
                              name="Personal Expenses"
                              stroke="#EF4444"
                              strokeWidth={2}
                              activeDot={{ r: 6 }}
                              dot={{ r: 3 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      )}
                    </CardContent>
                  </Card>

                  {/* Expense Breakdown Pie Chart */}
                  <ExpenseBreakdownCard summary={expenseBreakdown} />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </NavLayout>
  );
}
