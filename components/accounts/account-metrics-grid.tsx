"use client";

import React from "react";
import { ArrowDownLeft, Calendar, TrendingUp, Wallet } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency, formatSignedCurrency } from "@/lib/format";

interface AccountMetricsGridProps {
  totalCash: number;
  totalInitialCash: number;
  totalExpensesFromAccounts: number;
  netCashFlow: number;
}

export function AccountMetricsGrid({
  totalCash,
  totalInitialCash,
  totalExpensesFromAccounts,
  netCashFlow,
}: AccountMetricsGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card className="border-border shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <CardTitle className="text-sm font-medium font-sans">
            Total Liquidity
          </CardTitle>
          <Wallet className="h-4 w-4 text-primary" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold font-sans">
            {formatCurrency(totalCash)}
          </div>
          <p className="text-xs text-muted-foreground font-sans mt-1">
            Sum of current balances
          </p>
        </CardContent>
      </Card>

      <Card className="border-border shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <CardTitle className="text-sm font-medium font-sans">
            Initial Capital Base
          </CardTitle>
          <Calendar className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold font-sans">
            {formatCurrency(totalInitialCash)}
          </div>
          <p className="text-xs text-muted-foreground font-sans mt-1">
            Sum of starting balances
          </p>
        </CardContent>
      </Card>

      <Card className="border-border shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <CardTitle className="text-sm font-medium font-sans">
            Total Expenses (Paid)
          </CardTitle>
          <ArrowDownLeft className="h-4 w-4 text-rose-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold font-sans text-rose-600 dark:text-rose-400">
            {formatCurrency(totalExpensesFromAccounts)}
          </div>
          <p className="text-xs text-muted-foreground font-sans mt-1">
            Deducted from account floats
          </p>
        </CardContent>
      </Card>

      <Card className="border-border shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <CardTitle className="text-sm font-medium font-sans">
            Net Cash Growth
          </CardTitle>
          <TrendingUp
            className={`h-4 w-4 ${netCashFlow >= 0 ? "text-emerald-500" : "text-rose-500"}`}
          />
        </CardHeader>
        <CardContent>
          <div
            className={`text-2xl font-bold font-sans ${
              netCashFlow >= 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {formatSignedCurrency(netCashFlow)}
          </div>
          <p className="text-xs text-muted-foreground font-sans mt-1">
            Sales &amp; float flow additions
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
