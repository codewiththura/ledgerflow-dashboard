"use client";

import React from "react";
import { ArrowDownLeft, ArrowUpRight, Edit, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { formatCurrency } from "@/lib/format";
import type { AccountAdjustment } from "@/types/account";

interface AdjustmentsTableProps {
  adjustments: AccountAdjustment[];
  loading: boolean;
  onEdit: (adjustment: AccountAdjustment) => void;
  onDelete: (adjustmentId: string) => void;
}

export function AdjustmentsTable({
  adjustments,
  loading,
  onEdit,
  onDelete,
}: AdjustmentsTableProps) {
  return (
    <Card className="border border-border shadow-sm p-0">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Account</TableHead>
              <TableHead>Adjustment Type</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead>Adjusted By</TableHead>
              <TableHead>Date &amp; Time</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8">
                  <LoadingSpinner size="sm" className="py-0" />
                </TableCell>
              </TableRow>
            ) : adjustments.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="text-center py-8 text-muted-foreground italic"
                >
                  No adjustments have been recorded yet.
                </TableCell>
              </TableRow>
            ) : (
              adjustments.map((adj) => (
                <TableRow key={adj.id}>
                  <TableCell className="font-semibold capitalize">
                    {adj.accountName}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1 items-start">
                      {adj.type === "in" ? (
                        <Badge className="bg-emerald-100 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400 border-none font-sans font-normal gap-1">
                          <ArrowUpRight className="h-3 w-3" /> Cash In
                        </Badge>
                      ) : adj.type === "initial_balance" ? (
                        <Badge
                          variant="outline"
                          className="font-sans font-normal"
                        >
                          Initial Balance
                        </Badge>
                      ) : (
                        <Badge className="bg-rose-100 hover:bg-rose-100 text-rose-800 dark:bg-rose-950/30 dark:text-rose-400 border-none font-sans font-normal gap-1">
                          <ArrowDownLeft className="h-3 w-3" /> Cash Out
                        </Badge>
                      )}
                      {adj.isTransfer && (
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 py-0 h-4 bg-purple-50 text-purple-700 border-purple-200 font-sans font-normal dark:bg-purple-950/20 dark:text-purple-400 dark:border-purple-800/30"
                        >
                          Transfer
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-semibold">
                    {formatCurrency(adj.amount)}
                  </TableCell>
                  <TableCell className="max-w-xs truncate" title={adj.reason}>
                    {adj.reason}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {adj.createdByEmail}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {adj.createdAt
                      ? new Date(adj.createdAt).toLocaleString()
                      : "-"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        onClick={() => onEdit(adj)}
                        size="icon"
                        variant="outline"
                        className="h-8 w-8 text-primary border-border"
                        disabled={adj.isTransfer}
                        title={
                          adj.isTransfer
                            ? "Transfers cannot be edited"
                            : "Edit Adjustment"
                        }
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        onClick={() => onDelete(adj.id)}
                        size="icon"
                        variant="outline"
                        className="h-8 w-8 text-destructive hover:bg-destructive/10 border-destructive/20"
                        title={
                          adj.isTransfer
                            ? "Delete Transfer (Revert Both)"
                            : "Delete Adjustment"
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
