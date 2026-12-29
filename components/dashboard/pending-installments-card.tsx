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
import type { PendingInstallmentRow } from "@/lib/dashboard-utils";
import { useSettings } from "@/context/settings-context";

interface PendingInstallmentsCardProps {
  rows: PendingInstallmentRow[];
}

export function PendingInstallmentsCard({
  rows,
}: PendingInstallmentsCardProps) {
  const { formatDate } = useSettings();
  const totalPending = rows.reduce((sum, r) => sum + r.pending, 0);

  return (
    <Card className="border-border shadow-sm overflow-hidden flex flex-col">
      <CardHeader className="pb-3 flex flex-row items-start justify-between space-y-0 gap-2">
        <div>
          <CardTitle className="text-md font-sans">
            Pending Installments
          </CardTitle>
          <CardDescription className="text-xs font-sans">
            Customers with unpaid balances, oldest first.
          </CardDescription>
        </div>
        <Badge
          variant="outline"
          className={
            totalPending > 0
              ? "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400 font-sans text-xs tabular-nums shrink-0"
              : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-sans text-xs shrink-0"
          }
        >
          {totalPending > 0 ? `Ks ${totalPending.toLocaleString()}` : "All paid"}
        </Badge>
      </CardHeader>

      <CardContent className="p-0 flex-1 flex flex-col">
        {rows.length === 0 ? (
          <div className="flex h-[180px] items-center justify-center text-muted-foreground text-sm font-sans px-4">
            No pending installments in this period.
          </div>
        ) : (
          <>
            <div className="max-h-[300px] overflow-y-auto overflow-x-auto flex-1">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="text-xs">Customer</TableHead>
                    <TableHead className="text-xs">Service</TableHead>
                    <TableHead className="text-center text-xs w-[72px]">
                      Progress
                    </TableHead>
                    <TableHead className="text-right text-xs">Paid</TableHead>
                    <TableHead className="text-right text-xs">
                      Remaining
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => {
                    const progressPercent =
                      row.contractTotal > 0
                        ? Math.min(100, Math.round((row.paid / row.contractTotal) * 100))
                        : 0;
                    return (
                      <TableRow key={row.id}>
                        <TableCell className="max-w-[160px]">
                          <div className="font-medium text-xs truncate">
                            {row.customer}
                          </div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            {formatDate(row.date)}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-[160px]">
                          <div className="text-xs truncate">{row.serviceName}</div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {row.serviceType}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="inline-flex flex-col items-center gap-1">
                            <span className="text-[11px] font-medium tabular-nums">
                              {row.paidCount}/{row.totalCount}
                            </span>
                            <div className="w-12 h-1.5 rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full bg-emerald-500 rounded-full"
                                style={{ width: `${progressPercent}%` }}
                              />
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                          Ks {row.paid.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                          Ks {row.pending.toLocaleString()}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="border-t border-border bg-muted/20 px-4 py-2.5 flex items-center justify-between text-xs font-sans">
              <span className="text-muted-foreground">
                {rows.length} {rows.length === 1 ? "customer" : "customers"} pending
              </span>
              <span className="font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                Total Due: Ks {totalPending.toLocaleString()}
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
