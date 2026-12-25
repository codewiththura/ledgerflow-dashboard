"use client";

import React from "react";
import { ArrowDown, ArrowUpRight, Eye, EyeOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CompareBadge } from "@/components/dashboard/compare-badge";
import type { DashboardMetrics } from "@/lib/dashboard-utils";
import { formatCurrency, formatSignedCurrency } from "@/lib/format";

interface AdminBreakdownGridProps {
  metrics: DashboardMetrics;
  prevMetrics: DashboardMetrics;
  showCompare: boolean;
  totalAdjustments: number;
  totalAdjustmentCashIn: number;
  totalAdjustmentCashOut: number;
}

interface BreakdownCardProps {
  title: string;
  orderClass: string;
  current: number;
  previous: number;
  showCompare: boolean;
  isExpense?: boolean;
  subtitle?: string;
  footer?: React.ReactNode;
}

function BreakdownCard({
  title,
  orderClass,
  current,
  previous,
  showCompare,
  isExpense = false,
  subtitle,
  footer,
}: BreakdownCardProps) {
  return (
    <Card
      className={`col-span-1 ${orderClass} border-border shadow-sm bg-muted/10`}
    >
      <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
        <CardTitle className="text-xs font-medium font-sans text-muted-foreground">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1">
        <div className="flex flex-col items-baseline gap-2">
          <span className="text-lg font-bold font-sans">
            {formatCurrency(current)}
          </span>
          {showCompare && (
            <CompareBadge
              current={current}
              previous={previous}
              isCurrency
              isExpense={isExpense}
            />
          )}
        </div>
        {subtitle && (
          <p className="text-[10px] text-muted-foreground font-sans font-normal">
            {subtitle}
          </p>
        )}
        {footer}
      </CardContent>
    </Card>
  );
}

function ExpenseSplitFooter({
  business,
  personal,
}: {
  business: number;
  personal: number;
}) {
  return (
    <div className="mt-2 flex items-center flex-wrap gap-2 text-xs text-muted-foreground font-sans">
      <span className="inline-flex items-center gap-1">
        <span className="h-1.5 w-1.5 rounded-full bg-blue-500 inline-block" />
        Biz: {formatCurrency(business)}
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 inline-block" />
        Pers: {formatCurrency(personal)}
      </span>
    </div>
  );
}

export function AdminBreakdownGrid({
  metrics,
  prevMetrics,
  showCompare,
  totalAdjustments,
  totalAdjustmentCashIn,
  totalAdjustmentCashOut,
}: AdminBreakdownGridProps) {
  return (
    <div className="space-y-2 mt-4">
      <div className="flex items-center gap-2 px-1">
        <span className="text-xs text-muted-foreground tracking-wider font-sans">
          Admin Details (Public vs Personal)
        </span>
        <div className="h-px flex-1 bg-border" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <BreakdownCard
          title="Public Sales"
          orderClass="order-1 lg:order-1"
          current={metrics.sharedSales}
          previous={prevMetrics.sharedSales}
          showCompare={showCompare}
          subtitle="Visible to all users"
        />
        <BreakdownCard
          title="Personal Sales"
          orderClass="order-2 lg:order-5"
          current={metrics.privateSales}
          previous={prevMetrics.privateSales}
          showCompare={showCompare}
          subtitle="Private to owner"
        />
        <BreakdownCard
          title="Public Expenses"
          orderClass="order-3 lg:order-2"
          current={metrics.sharedExpenses}
          previous={prevMetrics.sharedExpenses}
          showCompare={showCompare}
          isExpense
          footer={
            <ExpenseSplitFooter
              business={metrics.sharedBusinessExpenses}
              personal={metrics.sharedPersonalExpenses}
            />
          }
        />
        <BreakdownCard
          title="Personal Expenses"
          orderClass="order-4 lg:order-6"
          current={metrics.privateExpenses}
          previous={prevMetrics.privateExpenses}
          showCompare={showCompare}
          isExpense
          footer={
            <ExpenseSplitFooter
              business={metrics.privateBusinessExpenses}
              personal={metrics.privatePersonalExpenses}
            />
          }
        />
        <BreakdownCard
          title="Public Net Profit"
          orderClass="order-5 lg:order-3"
          current={metrics.sharedRevenues}
          previous={prevMetrics.sharedRevenues}
          showCompare={showCompare}
          subtitle="Public sales minus spends"
        />
        <BreakdownCard
          title="Personal Net Profit (Remaining Balance)"
          orderClass="order-6 lg:order-7"
          current={metrics.privateRevenues}
          previous={prevMetrics.privateRevenues}
          showCompare={showCompare}
          subtitle="Personal sales minus spends"
        />

        <Card className="col-span-1 order-7 lg:order-4 border-border shadow-sm bg-muted/10">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium font-sans text-muted-foreground">
              Public vs Hidden Ratio
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <Eye className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-lg font-bold font-sans">
                  {metrics.sharedCustomerCount}
                </span>
              </div>
              <span className="text-muted-foreground font-sans text-sm">:</span>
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

        <Card className="col-span-1 order-8 lg:order-8 border-border shadow-sm bg-muted/10">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium font-sans text-muted-foreground">
              Total Adjustments / External Cash-in
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="flex flex-col items-baseline gap-2">
              <span
                className={`text-lg font-bold font-sans ${
                  totalAdjustments >= 0 ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {formatSignedCurrency(totalAdjustments)}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-sans">
              <span className="inline-flex items-center gap-1">
                <ArrowUpRight className="h-3 w-3 text-emerald-500" />
                In: {formatCurrency(totalAdjustmentCashIn)}
              </span>
              <span className="inline-flex items-center gap-1">
                <ArrowDown className="h-3 w-3 text-rose-500" />
                Out: {formatCurrency(totalAdjustmentCashOut)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
