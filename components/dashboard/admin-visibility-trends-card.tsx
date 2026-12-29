"use client";

import React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import type { RevenueTrendPoint } from "@/lib/dashboard-utils";

interface AdminVisibilityTrendsCardProps {
  data: RevenueTrendPoint[];
  formatLabel: (value: unknown) => string;
}

const formatAxisValue = (value: number) =>
  Math.abs(value) >= 1_000_000
    ? `${(value / 1_000_000).toFixed(1)}M`
    : Math.abs(value) >= 1_000
      ? `${Math.round(value / 1_000)}k`
      : `${value}`;

const TOOLTIP_STYLE = {
  background: "var(--popover, #FFFFFF)",
  color: "var(--popover-foreground, #09090B)",
  border: "1px solid var(--border, #E2E8F0)",
  borderRadius: "8px",
  fontSize: "12px",
};

interface TrendSeriesConfig {
  key: string;
  label: string;
  lineA: { dataKey: keyof RevenueTrendPoint; name: string; color: string };
  lineB: { dataKey: keyof RevenueTrendPoint; name: string; color: string };
}

const TREND_TABS: TrendSeriesConfig[] = [
  {
    key: "split",
    label: "Shared vs Private",
    lineA: { dataKey: "sharedSales", name: "Shared Inflow", color: "#10B981" },
    lineB: {
      dataKey: "privateSales",
      name: "Private Inflow",
      color: "#F59E0B",
    },
  },
  {
    key: "shared",
    label: "Shared Cash Flow",
    lineA: { dataKey: "sharedSales", name: "Shared Inflow", color: "#10B981" },
    lineB: {
      dataKey: "sharedExpenses",
      name: "Shared Expenses",
      color: "#EF4444",
    },
  },
  {
    key: "private",
    label: "Private Cash Flow",
    lineA: {
      dataKey: "privateSales",
      name: "Private Inflow",
      color: "#F59E0B",
    },
    lineB: {
      dataKey: "privateExpenses",
      name: "Private Expenses",
      color: "#EF4444",
    },
  },
];

export function AdminVisibilityTrendsCard({
  data,
  formatLabel,
}: AdminVisibilityTrendsCardProps) {
  return (
    <Card className="border-border shadow-sm overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-md font-sans">
          Visibility Trend Comparison
        </CardTitle>
        <CardDescription className="text-xs font-sans">
          Switch tabs to compare shared and private performance over time.
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-0">
        <Tabs defaultValue="split" className="w-full space-y-3">
          <TabsList className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex">
            {TREND_TABS.map((tab) => (
              <TabsTrigger key={tab.key} value={tab.key} className="text-xs">
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {TREND_TABS.map((tab) => (
            <TabsContent key={tab.key} value={tab.key} className="mt-0">
              <div className="h-[280px] -ml-2">
                {data.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-muted-foreground text-sm font-sans">
                    No data in this period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data}>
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
                        tickFormatter={formatAxisValue}
                        width={52}
                      />
                      <Tooltip
                        formatter={(value, name) => [
                          `Ks ${Number(value ?? 0).toLocaleString()}`,
                          String(name ?? ""),
                        ]}
                        labelFormatter={formatLabel}
                        contentStyle={TOOLTIP_STYLE}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line
                        type="monotone"
                        dataKey={tab.lineA.dataKey}
                        name={tab.lineA.name}
                        stroke={tab.lineA.color}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 5 }}
                      />
                      <Line
                        type="monotone"
                        dataKey={tab.lineB.dataKey}
                        name={tab.lineB.name}
                        stroke={tab.lineB.color}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
}
