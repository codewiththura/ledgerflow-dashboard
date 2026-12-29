"use client";

import React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ActivityFeedItem, ActivityType } from "@/lib/dashboard-utils";
import { useSettings } from "@/context/settings-context";

interface RecentActivityCardProps {
  items: ActivityFeedItem[];
}

const TYPE_META: Record<ActivityType, { label: string; className: string }> = {
  sale: {
    label: "Sale",
    className:
      "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  installment: {
    label: "Installment",
    className:
      "border-purple-500/20 bg-purple-500/10 text-purple-700 dark:text-purple-400",
  },
  income: {
    label: "Income",
    className:
      "border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  },
  expense: {
    label: "Expense",
    className: "border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400",
  },
};

export function RecentActivityCard({ items }: RecentActivityCardProps) {
  const { formatDate } = useSettings();
  return (
    <Card className="border-border shadow-sm overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-md font-sans">Recent Activity</CardTitle>
        <CardDescription className="text-xs font-sans">
          Latest public sales, installment payments, income, and expenses.
        </CardDescription>
      </CardHeader>

      <CardContent className="p-0">
        {items.length === 0 ? (
          <div className="flex h-[160px] items-center justify-center text-muted-foreground text-sm font-sans px-4">
            No recent activity in this period.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30 hover:bg-muted/30">
                  <TableHead className="text-xs w-[110px]">Date</TableHead>
                  <TableHead className="text-xs w-[110px]">Type</TableHead>
                  <TableHead className="text-xs">Description</TableHead>
                  <TableHead className="text-right text-xs">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const meta = TYPE_META[item.type];
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                        {formatDate(item.date)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`rounded-md px-1.5 py-0 h-5 text-[11px] font-medium ${meta.className}`}
                        >
                          {meta.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[280px]">
                        <div className="text-xs font-medium truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {item.subtitle}
                        </div>
                      </TableCell>
                      <TableCell
                        className={`text-right text-xs font-semibold tabular-nums whitespace-nowrap ${
                          item.isInflow
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {item.isInflow ? "+" : "-"}Ks{" "}
                        {item.amount.toLocaleString()}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
