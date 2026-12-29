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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ArrowDown, ArrowUpRight, Eye, EyeOff } from "lucide-react";
import { computeProfitMarginPercent } from "@/lib/dashboard-utils";

interface VisibilityMetricsProps {
  sharedInflow: number;
  privateInflow: number;
  sharedExpenses: number;
  privateExpenses: number;
  sharedBusinessExpenses: number;
  sharedPersonalExpenses: number;
  privateBusinessExpenses: number;
  privatePersonalExpenses: number;
  sharedProfit: number;
  privateProfit: number;
  sharedCustomers: number;
  privateCustomers: number;
  totalCustomers: number;
  adjustmentsCashIn: number;
  adjustmentsCashOut: number;
  adjustmentsNet: number;
}

export function AdminVisibilitySummary({
  sharedInflow,
  privateInflow,
  sharedExpenses,
  privateExpenses,
  sharedBusinessExpenses,
  sharedPersonalExpenses,
  privateBusinessExpenses,
  privatePersonalExpenses,
  sharedProfit,
  privateProfit,
  sharedCustomers,
  privateCustomers,
  totalCustomers,
  adjustmentsCashIn,
  adjustmentsCashOut,
  adjustmentsNet,
}: VisibilityMetricsProps) {
  const totalInflow = sharedInflow + privateInflow;
  const totalExpenses = sharedExpenses + privateExpenses;
  const totalProfit = sharedProfit + privateProfit;
  const totalBusinessExpenses =
    sharedBusinessExpenses + privateBusinessExpenses;
  const totalPersonalExpenses =
    sharedPersonalExpenses + privatePersonalExpenses;

  const sharedMargin = computeProfitMarginPercent(sharedProfit, sharedInflow);
  const privateMargin = computeProfitMarginPercent(
    privateProfit,
    privateInflow
  );
  const totalMargin = computeProfitMarginPercent(totalProfit, totalInflow);

  const sharedShare = totalInflow > 0 ? (sharedInflow / totalInflow) * 100 : 0;

  return (
    <Card className="border-border shadow-sm overflow-hidden">
      <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <CardTitle className="text-md font-sans">
            Shared vs Private Overview
          </CardTitle>
          <CardDescription className="text-xs font-sans">
            Side-by-side comparison of records visible to your team vs only you
            in this period.
          </CardDescription>
        </div>

        {totalInflow > 0 && (
          <div className="flex items-center gap-2 shrink-0 text-[11px] font-sans">
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
              <Eye className="h-3 w-3" />
              Shared {sharedShare.toFixed(0)}%
            </span>
            <span className="text-muted-foreground">/</span>
            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium tabular-nums">
              <EyeOff className="h-3 w-3" />
              Private {(100 - sharedShare).toFixed(0)}%
            </span>
          </div>
        )}
      </CardHeader>

      <CardContent className="p-0">
        {totalInflow > 0 && (
          <div className="px-4 pb-3">
            <div className="h-2 w-full rounded-full bg-amber-500/25 overflow-hidden flex">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${sharedShare}%` }}
              />
              <div
                className="h-full bg-amber-500 transition-all duration-300"
                style={{ width: `${100 - sharedShare}%` }}
              />
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <Table className="min-w-[560px]">
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="h-9 px-4 text-xs font-medium text-muted-foreground">
                  Visibility
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right">
                  Inflow
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right">
                  Expenses
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right">
                  Net Profit
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right">
                  Margin
                </TableHead>
                <TableHead className="h-9 px-4 text-xs font-medium text-muted-foreground text-right">
                  Buyers
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell className="px-4 py-2.5">
                  <Badge
                    variant="outline"
                    className="rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 gap-1"
                  >
                    <Eye className="h-3 w-3" />
                    Shared
                  </Badge>
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right text-[13px] font-medium tabular-nums">
                  Ks {sharedInflow.toLocaleString()}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right">
                  <div className="text-[13px] font-medium tabular-nums">
                    Ks {sharedExpenses.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-muted-foreground tabular-nums">
                    Biz {sharedBusinessExpenses.toLocaleString()} · Pers{" "}
                    {sharedPersonalExpenses.toLocaleString()}
                  </div>
                </TableCell>
                <TableCell
                  className={`px-3 py-2.5 text-right text-[13px] font-semibold tabular-nums ${
                    sharedProfit >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  Ks {sharedProfit.toLocaleString()}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right text-xs tabular-nums text-muted-foreground">
                  {sharedMargin !== null ? `${sharedMargin.toFixed(1)}%` : "—"}
                </TableCell>
                <TableCell className="px-4 py-2.5 text-right text-[13px] tabular-nums text-muted-foreground">
                  {sharedCustomers}
                </TableCell>
              </TableRow>

              <TableRow>
                <TableCell className="px-4 py-2.5">
                  <Badge
                    variant="outline"
                    className="rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400 gap-1"
                  >
                    <EyeOff className="h-3 w-3" />
                    Private
                  </Badge>
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right text-[13px] font-medium tabular-nums">
                  Ks {privateInflow.toLocaleString()}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right">
                  <div className="text-[13px] font-medium tabular-nums">
                    Ks {privateExpenses.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-muted-foreground tabular-nums">
                    Biz {privateBusinessExpenses.toLocaleString()} · Pers{" "}
                    {privatePersonalExpenses.toLocaleString()}
                  </div>
                </TableCell>
                <TableCell
                  className={`px-3 py-2.5 text-right text-[13px] font-semibold tabular-nums ${
                    privateProfit >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  Ks {privateProfit.toLocaleString()}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right text-xs tabular-nums text-muted-foreground">
                  {privateMargin !== null
                    ? `${privateMargin.toFixed(1)}%`
                    : "—"}
                </TableCell>
                <TableCell className="px-4 py-2.5 text-right text-[13px] tabular-nums text-muted-foreground">
                  {privateCustomers}
                </TableCell>
              </TableRow>

              <TableRow className="bg-muted/20 hover:bg-muted/20 font-semibold">
                <TableCell className="px-4 py-2.5 text-xs uppercase tracking-wider text-muted-foreground">
                  Total
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right text-[13px] tabular-nums">
                  Ks {totalInflow.toLocaleString()}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right">
                  <div className="text-[13px] tabular-nums">
                    Ks {totalExpenses.toLocaleString()}
                  </div>
                  <div className="text-[10px] font-normal text-muted-foreground tabular-nums">
                    Biz {totalBusinessExpenses.toLocaleString()} · Pers{" "}
                    {totalPersonalExpenses.toLocaleString()}
                  </div>
                </TableCell>
                <TableCell
                  className={`px-3 py-2.5 text-right text-[13px] tabular-nums ${
                    totalProfit >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  Ks {totalProfit.toLocaleString()}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right text-xs tabular-nums">
                  {totalMargin !== null ? `${totalMargin.toFixed(1)}%` : "—"}
                </TableCell>
                <TableCell className="px-4 py-2.5 text-right text-[13px] tabular-nums">
                  {totalCustomers}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        {/* Manual Account Adjustments in Selected Period */}
        <div className="border-t border-border bg-muted/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-sans">
          <span className="text-muted-foreground">
            Manual adjustments in selected period
          </span>
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <ArrowUpRight className="h-3 w-3" />
              In: Ks {adjustmentsCashIn.toLocaleString()}
            </span>
            <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
              <ArrowDown className="h-3 w-3" />
              Out: Ks {adjustmentsCashOut.toLocaleString()}
            </span>
            <span
              className={`font-semibold ${
                adjustmentsNet >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              Net: {adjustmentsNet >= 0 ? "+" : ""}Ks{" "}
              {adjustmentsNet.toLocaleString()}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
