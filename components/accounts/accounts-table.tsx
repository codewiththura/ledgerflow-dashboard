"use client";

import React from "react";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LoadingSpinner } from "@/components/loading-spinner";
import { formatCurrency, formatSignedCurrency } from "@/lib/format";
import type { Account } from "@/types/account";

interface AccountsTableProps {
  accounts: Account[];
  loading: boolean;
  cashInByAccount: Record<string, number>;
  cashOutByAccount: Record<string, number>;
}

export function AccountsTable({
  accounts,
  loading,
  cashInByAccount,
  cashOutByAccount,
}: AccountsTableProps) {
  return (
    <Card className="border border-border shadow-sm p-0">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Account Name</TableHead>
              <TableHead className="text-right">Initial Balance</TableHead>
              <TableHead className="text-right">Current Balance</TableHead>
              <TableHead className="text-right">Total Cash In</TableHead>
              <TableHead className="text-right">Total Cash Out</TableHead>
              <TableHead className="text-right">Total Growth Flow</TableHead>
              <TableHead>Created Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8">
                  <LoadingSpinner size="sm" className="py-0" />
                </TableCell>
              </TableRow>
            ) : accounts.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="text-center py-8 text-muted-foreground italic"
                >
                  No financial accounts configured.
                </TableCell>
              </TableRow>
            ) : (
              accounts.map((acc) => {
                const growth = acc.currentBalance - acc.initialBalance;
                return (
                  <TableRow key={acc.id}>
                    <TableCell className="font-semibold capitalize">
                      {acc.name}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(acc.initialBalance)}
                    </TableCell>
                    <TableCell className="text-right font-bold text-foreground">
                      {formatCurrency(acc.currentBalance)}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(cashInByAccount[acc.id] || 0)}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-rose-600 dark:text-rose-400">
                      {formatCurrency(cashOutByAccount[acc.id] || 0)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold ${
                        growth >= 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {formatSignedCurrency(growth)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {acc.createdAt
                        ? new Date(acc.createdAt).toLocaleDateString()
                        : "-"}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
