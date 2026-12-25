"use client";

import React from "react";
import { Banknote, Coins, TrendingUp, Users, Wallet } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CompareBadge } from "@/components/dashboard/compare-badge";
import type { DashboardMetrics } from "@/lib/dashboard-utils";
import { formatCurrency } from "@/lib/format";

interface KpiCardsProps {
  metrics: DashboardMetrics;
  prevMetrics: DashboardMetrics;
  showCompare: boolean;
  isAdmin: boolean;
  totalAvailableBalance: number;
}

export function KpiCards({
  metrics,
  prevMetrics,
  showCompare,
  isAdmin,
  totalAvailableBalance,
}: KpiCardsProps) {
  const currentInflow = metrics.totalInflow || metrics.totalSales;
  const previousInflow = prevMetrics.totalInflow || prevMetrics.totalSales;

  return (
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
              {formatCurrency(currentInflow)}
            </span>
            {showCompare && (
              <CompareBadge
                current={currentInflow}
                previous={previousInflow}
                isCurrency
                isExpense={false}
              />
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-sans">
            <span>Sales: {formatCurrency(metrics.totalSales)}</span>
            {metrics.totalCustomIncome > 0 && (
              <span>• Other: {formatCurrency(metrics.totalCustomIncome)}</span>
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
              {formatCurrency(metrics.totalExpenses)}
            </span>
            {showCompare && (
              <CompareBadge
                current={metrics.totalExpenses}
                previous={prevMetrics.totalExpenses}
                isCurrency
                isExpense
              />
            )}
          </div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground font-sans">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-blue-500 inline-block" />
              Biz: {formatCurrency(metrics.businessExpenses)}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-500 inline-block" />
              Pers: {formatCurrency(metrics.personalExpenses)}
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
              {formatCurrency(metrics.revenues)}
            </span>
            {showCompare && (
              <CompareBadge
                current={metrics.revenues}
                previous={prevMetrics.revenues}
                isCurrency
                isExpense={false}
              />
            )}
          </div>
          <p className="text-xs text-muted-foreground font-sans">
            Sales minus spends
          </p>
        </CardContent>
      </Card>

      {isAdmin ? (
        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium font-sans">
              Total Available Balance
            </CardTitle>
            <Banknote className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex flex-col items-baseline gap-2">
              <span className="text-2xl font-bold font-sans">
                {formatCurrency(totalAvailableBalance)}
              </span>
            </div>
            <p className="text-xs text-muted-foreground font-sans">
              Sum of all account balances
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium font-sans">
              Customers Count
            </CardTitle>
            <Users className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex flex-col items-baseline gap-2">
              <span className="text-2xl font-bold font-sans">
                {metrics.customerCount}
              </span>
              {showCompare && (
                <CompareBadge
                  current={metrics.customerCount}
                  previous={prevMetrics.customerCount}
                  isCurrency={false}
                  isExpense={false}
                />
              )}
            </div>
            <p className="text-xs text-muted-foreground font-sans">
              Distinct buying users
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
