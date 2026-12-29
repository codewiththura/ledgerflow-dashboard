"use client";

import React, { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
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

const TOP_EXPENSES_PAGE_SIZE = 5;

interface ExpenseBreakdownCardProps {
  summary: ExpenseBreakdownSummary;
  showTopExpenses?: boolean;
}

export function ExpenseBreakdownCard({
  summary,
  showTopExpenses = false,
}: ExpenseBreakdownCardProps) {
  const [page, setPage] = useState(0);

  const chartSegments = [
    { name: "Business", value: summary.businessTotal, color: "#3B82F6" },
    { name: "Personal", value: summary.personalTotal, color: "#F59E0B" },
  ].filter((seg) => seg.value > 0);

  const totalTopExpenses = summary.topExpenses.length;
  const totalPages = Math.max(
    1,
    Math.ceil(totalTopExpenses / TOP_EXPENSES_PAGE_SIZE)
  );
  const safePage = Math.min(page, totalPages - 1);
  const startIndex = safePage * TOP_EXPENSES_PAGE_SIZE;
  const visibleTopExpenses = summary.topExpenses.slice(
    startIndex,
    startIndex + TOP_EXPENSES_PAGE_SIZE
  );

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

            {showTopExpenses && totalTopExpenses > 0 && (
              <div className="border-t border-border pt-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-muted-foreground">
                    Top Expenses
                  </div>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-muted-foreground tabular-nums mr-1">
                        {startIndex + 1}–
                        {Math.min(
                          startIndex + TOP_EXPENSES_PAGE_SIZE,
                          totalTopExpenses
                        )}{" "}
                        of {totalTopExpenses}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        className="h-6 w-6"
                        disabled={safePage === 0}
                        onClick={() => setPage(Math.max(0, safePage - 1))}
                        aria-label="Previous top expenses"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        className="h-6 w-6"
                        disabled={safePage >= totalPages - 1}
                        onClick={() =>
                          setPage(Math.min(totalPages - 1, safePage + 1))
                        }
                        aria-label="Next top expenses"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
                <div className="divide-y divide-border/70">
                  {visibleTopExpenses.map((item, idx) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between py-1.5 text-xs font-sans gap-2"
                    >
                      <div className="min-w-0 truncate flex items-center gap-1.5">
                        <span className="text-[11px] text-muted-foreground tabular-nums w-4 shrink-0">
                          {startIndex + idx + 1}.
                        </span>
                        <span className="font-medium truncate">
                          {item.title}
                        </span>
                        {item.count > 1 && (
                          <span className="text-muted-foreground shrink-0 tabular-nums">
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
