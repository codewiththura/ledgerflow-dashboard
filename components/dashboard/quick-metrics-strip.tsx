"use client";

import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Clock, CheckCircle2, Users, Tag } from "lucide-react";
import type { QuickMetricsSummary } from "@/lib/dashboard-utils";

interface QuickMetricsStripProps {
  metrics: QuickMetricsSummary;
}

export function QuickMetricsStrip({ metrics }: QuickMetricsStripProps) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Card className="border-border shadow-sm bg-card">
        <CardContent className="p-4 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground font-sans truncate">
              Pending Receivables
            </p>
            <p className="text-lg font-bold font-sans tabular-nums mt-1 text-amber-600 dark:text-amber-400">
              Ks {metrics.pendingReceivables.toLocaleString()}
            </p>
            <p className="text-[11px] text-muted-foreground font-sans mt-0.5">
              {metrics.pendingOrdersCount}{" "}
              {metrics.pendingOrdersCount === 1 ? "unpaid order" : "unpaid orders"}
            </p>
          </div>
          <Clock className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
        </CardContent>
      </Card>

      <Card className="border-border shadow-sm bg-card">
        <CardContent className="p-4 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground font-sans truncate">
              Collection Rate
            </p>
            <p className="text-lg font-bold font-sans tabular-nums mt-1 text-foreground">
              {metrics.collectionRate !== null
                ? `${metrics.collectionRate.toFixed(1)}%`
                : "—"}
            </p>
            <p className="text-[11px] text-muted-foreground font-sans mt-0.5">
              Service installments paid
            </p>
          </div>
          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
        </CardContent>
      </Card>

      <Card className="border-border shadow-sm bg-card">
        <CardContent className="p-4 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground font-sans truncate">
              Active Customers
            </p>
            <p className="text-lg font-bold font-sans tabular-nums mt-1 text-foreground">
              {metrics.activeCustomers.toLocaleString()}
            </p>
            <p className="text-[11px] text-muted-foreground font-sans mt-0.5">
              Unique buyers · {metrics.totalOrders}{" "}
              {metrics.totalOrders === 1 ? "order" : "orders"}
            </p>
          </div>
          <Users className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
        </CardContent>
      </Card>

      <Card className="border-border shadow-sm bg-card">
        <CardContent className="p-4 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground font-sans truncate">
              Total Discounts
            </p>
            <p className="text-lg font-bold font-sans tabular-nums mt-1 text-foreground">
              Ks {metrics.totalDiscounts.toLocaleString()}
            </p>
            <p className="text-[11px] text-muted-foreground font-sans mt-0.5">
              Applied in this period
            </p>
          </div>
          <Tag className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
        </CardContent>
      </Card>
    </div>
  );
}
