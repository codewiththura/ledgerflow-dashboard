"use client";

import React, { useCallback, useMemo, useState } from "react";
import { collection, orderBy, query, where } from "firebase/firestore";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ExpenseFormDialog } from "@/components/expenses/expense-form-dialog";
import { ExpensesTable } from "@/components/expenses/expenses-table";
import { LoadingSpinner } from "@/components/loading-spinner";
import { NavLayout } from "@/components/nav-layout";
import { PaginationControls } from "@/components/pagination-controls";
import { useAuth } from "@/context/auth-context";
import { useAccounts } from "@/hooks/use-accounts";
import { useFirestorePagination } from "@/hooks/use-firestore-pagination";
import { db } from "@/lib/firebase";
import { sortByDateDescThenCreatedAtDesc } from "@/lib/format";
import {
  deleteExpenseTransaction,
  toggleExpenseVisibility,
} from "@/services/expenses.service";
import type { Expense } from "@/types/transaction";

export default function ExpensesPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const userId = profile?.uid || "";

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [expenseIdToDelete, setExpenseIdToDelete] = useState<string | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const { accounts } = useAccounts(Boolean(profile));

  const createExpensesQuery = useCallback(() => {
    if (!profile || profile.role === "admin") {
      return query(collection(db, "expenses"), orderBy("date", "desc"));
    }
    return query(
      collection(db, "expenses"),
      where("shared", "==", true),
      orderBy("date", "desc")
    );
  }, [profile]);

  const {
    items: expenses,
    loading,
    page,
    pageSize,
    setPageSize,
    totalCount,
    hasMore,
    nextPage,
    prevPage,
    refresh,
  } = useFirestorePagination<Expense>(
    createExpensesQuery,
    10,
    [profile?.role],
    Boolean(profile)
  );

  const sortedExpenses = useMemo(
    () => sortByDateDescThenCreatedAtDesc(expenses),
    [expenses]
  );

  const handleOpenEdit = useCallback((expense: Expense) => {
    setEditingExpense(expense);
    setEditDialogOpen(true);
  }, []);

  const handleToggleVisibility = useCallback(
    async (expense: Expense) => {
      if (!isAdmin) return;
      try {
        await toggleExpenseVisibility(expense.id, expense.shared);
        await refresh();
      } catch (err) {
        console.error("Error toggling expense visibility:", err);
      }
    },
    [isAdmin, refresh]
  );

  const triggerDelete = useCallback((id: string) => {
    setExpenseIdToDelete(id);
    setDeleteConfirmOpen(true);
  }, []);

  const handleConfirmDelete = async () => {
    if (!expenseIdToDelete) return;
    const expenseData = expenses.find((e) => e.id === expenseIdToDelete);
    if (!expenseData) return;

    setDeleting(true);
    try {
      await deleteExpenseTransaction(expenseIdToDelete, expenseData);
      setDeleteConfirmOpen(false);
      setExpenseIdToDelete(null);
      await refresh();
    } catch (err) {
      console.error("Error deleting expense:", err);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <NavLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold font-sans tracking-tight">
              Expenses Log
            </h2>
            <p className="text-sm text-muted-foreground font-sans">
              Track business operational costs and spending.
            </p>
          </div>

          <Button
            className="flex items-center gap-2"
            onClick={() => setCreateDialogOpen(true)}
          >
            <Plus className="h-4 w-4" /> Add Expense
          </Button>
        </div>

        <Card className="border border-border shadow-sm">
          <CardHeader className="p-4 sm:p-6 border-b border-border">
            <CardTitle className="text-md font-bold font-sans">
              Expenses List
            </CardTitle>
            <CardDescription className="text-xs font-sans">
              {totalCount} expenses logged.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {loading ? (
              <LoadingSpinner />
            ) : sortedExpenses.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground font-sans text-sm">
                No expenses logged. Add an expense to get started.
              </div>
            ) : (
              <ExpensesTable
                expenses={sortedExpenses}
                isAdmin={isAdmin}
                onEdit={handleOpenEdit}
                onDelete={triggerDelete}
                onToggleVisibility={handleToggleVisibility}
              />
            )}
          </CardContent>
          {!loading && sortedExpenses.length > 0 && (
            <PaginationControls
              page={page}
              pageSize={pageSize}
              totalCount={totalCount}
              onPageSizeChange={setPageSize}
              onPrevPage={prevPage}
              onNextPage={nextPage}
              hasMore={hasMore}
              loading={loading}
            />
          )}
        </Card>
      </div>

      <ExpenseFormDialog
        mode="create"
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        accounts={accounts}
        isAdmin={isAdmin}
        userId={userId}
        onSaved={refresh}
      />

      <ExpenseFormDialog
        mode="edit"
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        expense={editingExpense}
        accounts={accounts}
        isAdmin={isAdmin}
        userId={userId}
        onSaved={refresh}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete Expense"
        description="Are you sure you want to permanently delete this expense log? This action cannot be undone."
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </NavLayout>
  );
}
