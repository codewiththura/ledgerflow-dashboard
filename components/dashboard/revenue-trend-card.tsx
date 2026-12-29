"use client";

import React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import {
  formatPeriodBucketLabel,
  type ChartGranularity,
  type RevenueTrendPoint,
} from "@/lib/dashboard-utils";

interface RevenueTrendCardProps {
  data: RevenueTrendPoint[];
  granularity: ChartGranularity;
  onGranularityChange: (next: ChartGranularity) => void;
  includeYearInLabel?: boolean;
  className?: string;
}

export function RevenueTrendCard({
  data,
  granularity,
  onGranularityChange,
  includeYearInLabel = false,
  className = "",
}: RevenueTrendCardProps) {
  const formatLabel = (value: unknown) =>
    typeof value === "string"
      ? formatPeriodBucketLabel(value, granularity, includeYearInLabel)
      : String(value ?? "");

  return (
    <Card className={`border-border shadow-sm ${className}`}>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3">
        <div>
          <CardTitle className="text-md font-sans">
            {granularity === "monthly" ? "Monthly Cash Flow" : "Daily Cash Flow"}
          </CardTitle>
          <CardDescription className="text-xs font-sans">
            Inflow vs expenses with net profit trend.
          </CardDescription>
        </div>

        <div
          className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5 self-start sm:self-auto"
          role="group"
          aria-label="Chart interval"
        >
          <Button
            type="button"
            variant={granularity === "daily" ? "default" : "ghost"}
            size="xs"
            onClick={() => onGranularityChange("daily")}
            className="h-6 px-2.5 text-xs"
          >
            Daily
          </Button>
          <Button
            type="button"
            variant={granularity === "monthly" ? "default" : "ghost"}
            size="xs"
            onClick={() => onGranularityChange("monthly")}
            className="h-6 px-2.5 text-xs"
          >
            Monthly
          </Button>
        </div>
      </CardHeader>

      <CardContent className="h-[300px] pl-0 pr-3">
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center text-muted-foreground text-sm font-sans pl-4">
            No transactions in this period.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data}>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="currentColor"
                className="text-border"
              />
              <XAxis
                dataKey="date"
                stroke="#888888"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={formatLabel}
                minTickGap={16}
              />
              <YAxis
                stroke="#888888"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: number) =>
                  Math.abs(value) >= 1_000_000
                    ? `${(value / 1_000_000).toFixed(1)}M`
                    : Math.abs(value) >= 1_000
                      ? `${Math.round(value / 1_000)}k`
                      : `${value}`
                }
                width={52}
              />
              <Tooltip
                formatter={(value, name) => [
                  `Ks ${Number(value ?? 0).toLocaleString()}`,
                  String(name ?? ""),
                ]}
                labelFormatter={formatLabel}
                contentStyle={{
                  background: "var(--popover, #FFFFFF)",
                  color: "var(--popover-foreground, #09090B)",
                  border: "1px solid var(--border, #E2E8F0)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                dataKey="sales"
                name="Inflow"
                fill="#10B981"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
              <Bar
                dataKey="expenses"
                name="Expenses"
                fill="#EF4444"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
              <Line
                type="monotone"
                dataKey="net"
                name="Net Profit"
                stroke="#3B82F6"
                strokeWidth={2}
                dot={granularity === "monthly" ? { r: 2.5 } : false}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
