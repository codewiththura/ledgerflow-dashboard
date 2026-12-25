"use client";

import React from "react";
import { Edit, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { VisibilityBadge } from "@/components/visibility-badge";
import { formatCurrency } from "@/lib/format";
import type { Expense } from "@/types/transaction";

interface ExpensesTableProps {
  expenses: Expense[];
  isAdmin: boolean;
  onEdit: (expense: Expense) => void;
  onDelete: (expenseId: string) => void;
  onToggleVisibility: (expense: Expense) => void;
}

export function ExpensesTable({
  expenses,
  isAdmin,
  onEdit,
  onDelete,
  onToggleVisibility,
}: ExpensesTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          <TableHead>Title</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Notes</TableHead>
          <TableHead>Account</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          {isAdmin && <TableHead className="text-center">Visibility</TableHead>}
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {expenses.map((expense) => {
          const typeLabel = expense.expenseType
            ? expense.expenseType.charAt(0).toUpperCase() +
              expense.expenseType.slice(1)
            : "Business";

          return (
            <TableRow key={expense.id}>
              <TableCell className="whitespace-nowrap">{expense.date}</TableCell>
              <TableCell className="font-medium">{expense.title}</TableCell>
              <TableCell>
                <Badge
                  variant="outline"
                  className={
                    expense.expenseType === "personal"
                      ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50"
                      : "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/50"
                  }
                >
                  {typeLabel}
                </Badge>
              </TableCell>
              <TableCell className="text-muted-foreground text-sm max-w-[200px] truncate">
                {expense.note || "-"}
              </TableCell>
              <TableCell className="font-sans font-medium text-xs text-muted-foreground">
                {expense.accountName || "-"}
              </TableCell>
              <TableCell className="text-right">
                {formatCurrency(expense.amount)}
              </TableCell>
              {isAdmin && (
                <TableCell className="text-center">
                  <VisibilityBadge
                    shared={expense.shared}
                    interactive
                    onClick={() => onToggleVisibility(expense)}
                  />
                </TableCell>
              )}
              <TableCell className="text-right">
                <div className="flex justify-end gap-2">
                  <Button
                    onClick={() => onEdit(expense)}
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 text-primary border-border"
                    title="Edit Expense"
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    onClick={() => onDelete(expense.id)}
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 text-destructive hover:bg-destructive/10 border-destructive/20"
                    title="Delete Expense"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
