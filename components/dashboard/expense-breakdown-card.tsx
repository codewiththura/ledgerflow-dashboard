"use client";

import React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from "recharts";
import type { ExpenseBreakdownSummary } from "@/lib/dashboard-utils";

interface ExpenseBreakdownCardProps {
  summary: ExpenseBreakdownSummary;
  showTopExpenses?: boolean;
}

export function ExpenseBreakdownCard({
  summary,
  showTopExpenses = false,
}: ExpenseBreakdownCardProps) {
  const chartSegments = [
    { name: "Business", value: summary.businessTotal, color: "#3B82F6" },
    { name: "Personal", value: summary.personalTotal, color: "#F59E0B" },
  ].filter((seg) => seg.value > 0);

  return (
    <Card className="border-border shadow-sm overflow-hidden flex flex-col">
      <CardHeader className="pb-2">
        <CardTitle className="text-md font-sans">Expense Breakdown</CardTitle>
        <CardDescription className="text-xs font-sans">
          Business vs Personal expense distribution.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col gap-3">
        {summary.total === 0 ? (
          <div className="flex h-[240px] items-center justify-center text-muted-foreground text-sm font-sans">
            No expenses in this period.
          </div>
        ) : (
          <>
            <div className={showTopExpenses ? "h-[210px]" : "h-[260px]"}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartSegments}
                    cx="50%"
                    cy="50%"
                    innerRadius={showTopExpenses ? 48 : 60}
                    outerRadius={showTopExpenses ? 78 : 96}
                    paddingAngle={4}
                    dataKey="value"
                    label={({ name, percent }) =>
                      `${name} ${((percent ?? 0) * 100).toFixed(1)}%`
                    }
                    labelLine={false}
                  >
                    {chartSegments.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => [
                      `Ks ${Number(value ?? 0).toLocaleString()}`,
                    ]}
                    contentStyle={{
                      background: "var(--popover, #FFFFFF)",
                      color: "var(--popover-foreground, #09090B)",
                      border: "1px solid var(--border, #E2E8F0)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 12 }}
                    formatter={(value) => (
                      <span className="font-sans text-xs">{value}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {showTopExpenses && summary.topExpenses.length > 0 && (
              <div className="border-t border-border pt-3 space-y-1.5">
                <div className="text-xs text-muted-foreground">
                  Top Expenses
                </div>
                <div className="divide-y divide-border/70">
                  {summary.topExpenses.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between py-1.5 text-xs font-sans gap-2"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-medium">{item.title}</span>
                        {item.count > 1 && (
                          <span className="text-muted-foreground ml-1 tabular-nums">
                            ({item.count}x)
                          </span>
                        )}
                      </div>
                      <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                        Ks {item.amount.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
