"use client";

import React from "react";
import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DailyChartPoint, DashboardMetrics } from "@/lib/dashboard-utils";
import { formatCurrency, formatDateLabel } from "@/lib/format";

const TOOLTIP_STYLE = {
  background: "#FFFFFF",
  border: "1px solid #E2E8F0",
};

const formatTooltipValue = (value: unknown) => [formatCurrency(Number(value))];
const formatYAxis = (value: unknown) => formatCurrency(Number(value));

export function RevenueTrendChart({
  chartData,
}: {
  chartData: DailyChartPoint[];
}) {
  return (
    <Card className="lg:col-span-2 border-border shadow-sm">
      <CardHeader>
        <CardTitle className="text-md font-sans">Revenue Trend</CardTitle>
        <CardDescription className="text-xs font-sans">
          Total daily sales vs expenses breakdown.
        </CardDescription>
      </CardHeader>
      <CardContent className="h-[300px] pl-0">
        {chartData.length === 0 ? (
          <div className="flex h-full items-center justify-center text-muted-foreground text-sm font-sans">
            No data to chart.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <XAxis
                dataKey="date"
                stroke="#888888"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={formatDateLabel}
              />
              <YAxis
                stroke="#888888"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={formatYAxis}
              />
              <Tooltip
                formatter={formatTooltipValue}
                labelFormatter={formatDateLabel}
                contentStyle={TOOLTIP_STYLE}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                dataKey="sales"
                name="Total Sales"
                fill="#10B981"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="expenses"
                name="Total Expenses"
                fill="#EF4444"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

interface ComparisonLineChartProps {
  title: string;
  description: string;
  chartData: DailyChartPoint[];
  lines: { dataKey: keyof DailyChartPoint; name: string; color: string }[];
}

function ComparisonLineChart({
  title,
  description,
  chartData,
  lines,
}: ComparisonLineChartProps) {
  return (
    <Card className="border-border shadow-sm">
      <CardHeader>
        <CardTitle className="text-md font-sans">{title}</CardTitle>
        <CardDescription className="text-xs font-sans">
          {description}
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
                tickFormatter={formatDateLabel}
              />
              <YAxis
                stroke="#888888"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={formatYAxis}
              />
              <Tooltip
                formatter={formatTooltipValue}
                labelFormatter={formatDateLabel}
                contentStyle={TOOLTIP_STYLE}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {lines.map((line) => (
                <Line
                  key={line.dataKey}
                  type="monotone"
                  dataKey={line.dataKey}
                  name={line.name}
                  stroke={line.color}
                  strokeWidth={2}
                  activeDot={{ r: 6 }}
                  dot={{ r: 3 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function AdminAnalyticsCharts({
  chartData,
  metrics,
}: {
  chartData: DailyChartPoint[];
  metrics: DashboardMetrics;
}) {
  return (
    <div className="space-y-4 mt-6">
      <div className="flex items-center gap-2 px-1">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider font-sans">
          Admin Analytics (Trends)
        </span>
        <div className="h-px flex-1 bg-border" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ComparisonLineChart
          title="Public Sales vs Personal Sales"
          description="Daily breakdown of public vs personal sales."
          chartData={chartData}
          lines={[
            {
              dataKey: "sharedSales",
              name: "Public Sales",
              color: "#10B981",
            },
            {
              dataKey: "privateSales",
              name: "Personal Sales",
              color: "#F59E0B",
            },
          ]}
        />
        <ComparisonLineChart
          title="Public Sales vs Expenses"
          description="Daily comparison of public sales against public expenditures."
          chartData={chartData}
          lines={[
            {
              dataKey: "sharedSales",
              name: "Public Sales",
              color: "#10B981",
            },
            {
              dataKey: "sharedExpenses",
              name: "Public Expenses",
              color: "#EF4444",
            },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ComparisonLineChart
          title="Personal Sales vs Expenses"
          description="Daily breakdown of personal (hidden) sales against expenses."
          chartData={chartData}
          lines={[
            {
              dataKey: "privateSales",
              name: "Personal Sales",
              color: "#F59E0B",
            },
            {
              dataKey: "privateExpenses",
              name: "Personal Expenses",
              color: "#EF4444",
            },
          ]}
        />

        <Card className="border-border shadow-sm">
          <CardHeader>
            <CardTitle className="text-md font-sans">
              Expense Breakdown
            </CardTitle>
            <CardDescription className="text-xs font-sans">
              Business vs Personal expense distribution.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {metrics.totalExpenses === 0 ? (
              <div className="flex h-full items-center justify-center text-muted-foreground text-sm font-sans">
                No expenses in this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={[
                      { name: "Business", value: metrics.businessExpenses },
                      { name: "Personal", value: metrics.personalExpenses },
                    ]}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={4}
                    dataKey="value"
                    label={({ name, percent }) =>
                      `${name} ${((percent ?? 0) * 100).toFixed(1)}%`
                    }
                    labelLine={false}
                  >
                    <Cell fill="#3B82F6" />
                    <Cell fill="#F59E0B" />
                  </Pie>
                  <Tooltip
                    formatter={formatTooltipValue}
                    contentStyle={TOOLTIP_STYLE}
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
      </div>
    </div>
  );
}
