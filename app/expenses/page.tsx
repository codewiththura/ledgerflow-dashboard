"use client";

import React, { useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  type QueryConstraint,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/auth-context";
import { useSettings } from "@/context/settings-context";
import { NavLayout } from "@/components/nav-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RequiredLabel } from "@/components/required-label";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DataErrorState } from "@/components/data-error-state";
import { DateFilterBar } from "@/components/date-filter-bar";
import { PaginationControls } from "@/components/pagination-controls";
import { SearchInput } from "@/components/search-input";
import { SortableTableHead } from "@/components/sortable-table-head";
import { useFirestorePagination } from "@/hooks/use-firestore-pagination";
import { useFirestoreSearch } from "@/hooks/use-firestore-search";
import { matchesExpenseSearch } from "@/lib/search-utils";
import {
  cycleSortState,
  formatSortLabel,
  sortRecords,
  type SortField,
  type SortState,
} from "@/lib/sort-utils";
import {
  INITIAL_DATE_FILTER,
  resolveDateRange,
  type DateFilterValue,
} from "@/lib/date-filter-utils";
import {
  Account,
  createExpenseTransaction,
  deleteExpenseTransaction,
  updateExpenseTransaction,
} from "@/lib/accounts-db";
import {
  filterAccountsForRole,
  getDefaultAccountIdForRole,
} from "@/lib/account-access";
import {
  canChangeVisibility,
  canModifyScopedRecord,
  enforceSharedVisibility,
  isAdminRole,
  requiresSharedScope,
} from "@/lib/permissions";
import { getActionErrorMessage } from "@/lib/firestore-error";
import { validateExpenseInput } from "@/lib/expense-utils";
import { Loader2, Pencil, Plus, Trash2, X } from "lucide-react";

interface Expense {
  id: string;
  title: string;
  amount: number;
  date: string;
  note: string;
  shared: boolean;
  createdBy: string;
  createdAt: string;
  expenseType?: "business" | "personal";
  accountId?: string;
  accountName?: string;
}

interface ExpenseFormDialogProps {
  mode: "create" | "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expense?: Expense | null;
  accounts: Account[];
  defaultAccountId?: string;
  userRole?: string;
  userId: string;
  onSaved: () => Promise<void>;
}

function ExpenseFormDialog({
  mode,
  open,
  onOpenChange,
  expense,
  accounts,
  defaultAccountId,
  userRole,
  userId,
  onSaved,
}: ExpenseFormDialogProps) {
  const isEdit = mode === "edit";
  const canToggleVisibility = canChangeVisibility(userRole);

  const [title, setTitle] = useState(isEdit ? expense?.title || "" : "");
  const [amount, setAmount] = useState(
    isEdit && expense ? expense.amount.toString() : ""
  );
  const [accountId, setAccountId] = useState(
    isEdit
      ? expense?.accountId || ""
      : getDefaultAccountIdForRole(accounts, userRole, defaultAccountId)
  );
  const [expenseType, setExpenseType] = useState<"business" | "personal">(
    isEdit ? expense?.expenseType || "business" : "business"
  );
  const [date, setDate] = useState(
    isEdit
      ? expense?.date || new Date().toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0]
  );
  const [note, setNote] = useState(isEdit ? expense?.note || "" : "");
  const [visibility, setVisibility] = useState<"Shared" | "Only Me">(
    isEdit ? (expense?.shared ? "Shared" : "Only Me") : "Shared"
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeAccountId =
    accountId ||
    (!isEdit
      ? getDefaultAccountIdForRole(accounts, userRole, defaultAccountId)
      : "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = validateExpenseInput({
      title,
      amount,
      accountId: activeAccountId,
      date,
    });
    if (!validation.isValid) {
      setFormError(validation.error);
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit && expense) {
        const updatedFields = {
          title: title.trim(),
          amount: validation.parsedAmount,
          date,
          note: note.trim(),
          expenseType,
          accountId: activeAccountId,
          shared: enforceSharedVisibility(userRole, visibility === "Shared"),
        };
        await updateExpenseTransaction(expense.id, updatedFields, expense);
      } else {
        const isShared = enforceSharedVisibility(
          userRole,
          visibility === "Shared"
        );
        await createExpenseTransaction(
          {
            title: title.trim(),
            amount: validation.parsedAmount,
            date,
            note: note.trim(),
            shared: isShared,
            createdBy: userId,
            createdAt: new Date().toISOString(),
            expenseType,
          },
          activeAccountId
        );
      }

      onOpenChange(false);
      await onSaved();
    } catch (err: unknown) {
      console.warn("Error saving expense:", err);
      setFormError(
        getActionErrorMessage(
          err,
          isEdit ? "Failed to update expense." : "Failed to save expense."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="sm:max-w-[440px] p-0 gap-0 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]"
      >
        <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
          <DialogTitle className="text-sm font-semibold">
            {isEdit ? "Edit Expense" : "New Expense"}
          </DialogTitle>
        </DialogHeader>

        <form
          id="expense-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-3.5"
        >
          {formError && (
            <Alert variant="destructive" className="py-2">
              <AlertDescription className="text-xs">
                {formError}
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-1.5">
            <RequiredLabel htmlFor="exp-title" required>
              Title
            </RequiredLabel>
            <Input
              id="exp-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Office rent, utilities"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <RequiredLabel htmlFor="exp-amount" required>
                Amount (Ks)
              </RequiredLabel>
              <Input
                id="exp-amount"
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="text-right tabular-nums"
                required
              />
            </div>

            <div className="space-y-1.5">
              <RequiredLabel htmlFor="exp-date" required>
                Date
              </RequiredLabel>
              <Input
                id="exp-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="tabular-nums"
                required
              />
            </div>

            <div className="space-y-1.5">
              <RequiredLabel htmlFor="exp-account" required>
                Account
              </RequiredLabel>
              <Select value={activeAccountId} onValueChange={setAccountId}>
                <SelectTrigger id="exp-account" className="w-full">
                  <SelectValue
                    placeholder={
                      isEdit &&
                      activeAccountId &&
                      !accounts.some((acc) => acc.id === activeAccountId)
                        ? "Current account (restricted)"
                        : "Select account"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>
                      {acc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <RequiredLabel htmlFor="exp-type" required>
                Type
              </RequiredLabel>
              <Select
                value={expenseType}
                onValueChange={(val: "business" | "personal") =>
                  setExpenseType(val)
                }
              >
                <SelectTrigger id="exp-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="business">Business</SelectItem>
                  <SelectItem value="personal">Personal</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <RequiredLabel htmlFor="exp-note">Note</RequiredLabel>
            <Input
              id="exp-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note"
            />
          </div>

          {canToggleVisibility && (
            <div className="space-y-1.5">
              <RequiredLabel htmlFor="exp-visibility" required>
                Visibility
              </RequiredLabel>
              <Select
                value={visibility}
                onValueChange={(val: "Shared" | "Only Me") =>
                  setVisibility(val)
                }
              >
                <SelectTrigger id="exp-visibility" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Shared">Shared</SelectItem>
                  <SelectItem value="Only Me">Only Me</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </form>

        <DialogFooter className="shrink-0 mx-0 mb-0 rounded-none border-t border-border bg-muted/30 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 flex-row justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
            className="flex-1 sm:flex-none h-10 sm:h-7"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="expense-form"
            size="sm"
            disabled={submitting}
            className="flex-1 sm:flex-none h-10 sm:h-7"
          >
            {submitting
              ? "Saving..."
              : isEdit
                ? "Save Changes"
                : "Create Expense"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function ExpensesPage() {
  const { profile } = useAuth();
  const { defaultAccountId, formatDate } = useSettings();
  const isAdmin = isAdminRole(profile?.role);
  const canToggleVisibility = canChangeVisibility(profile?.role);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [expenseIdToDelete, setExpenseIdToDelete] = useState<string | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(
    INITIAL_DATE_FILTER
  );
  const [sortState, setSortState] = useState<SortState | null>(null);

  React.useEffect(() => {
    if (!profile) return;
    const q = query(collection(db, "accounts"), orderBy("name", "asc"));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: Account[] = [];
        snapshot.forEach((d) => {
          list.push({ id: d.id, ...d.data() } as Account);
        });
        setAccounts(list);
      },
      (err) => {
        console.warn("Accounts subscription error:", err);
        setActionError(err);
      }
    );
  }, [profile]);

  const visibleAccounts = React.useMemo(
    () => filterAccountsForRole(accounts, profile?.role, defaultAccountId),
    [accounts, profile?.role, defaultAccountId]
  );

  const resolvedDateRange = React.useMemo(
    () => resolveDateRange(dateFilter),
    [dateFilter]
  );
  const filterStartDate = resolvedDateRange?.start || "";
  const filterEndDate = resolvedDateRange?.end || "";
  const hasDateFilter = resolvedDateRange !== null;

  const createExpensesQuery = React.useCallback(() => {
    const constraints: QueryConstraint[] = [];
    if (requiresSharedScope(profile?.role)) {
      constraints.push(where("shared", "==", true));
    }
    if (filterStartDate) {
      constraints.push(where("date", ">=", filterStartDate));
    }
    if (filterEndDate) {
      constraints.push(where("date", "<=", filterEndDate));
    }
    constraints.push(orderBy("date", "desc"));
    return query(collection(db, "expenses"), ...constraints);
  }, [profile, filterStartDate, filterEndDate]);

  const {
    items: expenses,
    loading,
    error,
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
    [profile?.role, filterStartDate, filterEndDate],
    !!profile
  );

  const sortExpensesList = React.useCallback(
    (list: Expense[]) =>
      sortRecords(
        list,
        sortState,
        (e) => e.date,
        (e) => e.amount,
        (e) => e.createdAt || ""
      ),
    [sortState]
  );

  const search = useFirestoreSearch<Expense>({
    createQuery: createExpensesQuery,
    matcher: matchesExpenseSearch,
    sort: sortExpensesList,
    forceClientMode: sortState !== null,
    deps: [profile?.role, filterStartDate, filterEndDate],
    enabled: !!profile,
    pageSizeDefault: 10,
  });

  const sortedExpenses = React.useMemo(
    () => sortExpensesList(expenses),
    [expenses, sortExpensesList]
  );

  const isClientMode = search.isClientMode;
  const activeItems = isClientMode ? search.items : sortedExpenses;
  const activeLoading = isClientMode ? search.loading : loading;
  const activeError = isClientMode ? search.error : error;
  const activePage = isClientMode ? search.page : page;
  const activePageSize = isClientMode ? search.pageSize : pageSize;
  const activeTotalCount = isClientMode ? search.totalCount : totalCount;
  const activeHasMore = isClientMode ? search.hasMore : hasMore;

  const handleToggleSort = React.useCallback(
    (field: SortField) => {
      setSortState((prev) => cycleSortState(prev, field));
      search.resetPage();
    },
    [search]
  );

  const handleClearSort = React.useCallback(() => {
    setSortState(null);
    search.resetPage();
  }, [search]);

  const refreshAll = React.useCallback(async () => {
    await Promise.allSettled([refresh(), search.invalidateCache()]);
  }, [refresh, search]);

  const handleOpenEdit = (expense: Expense) => {
    if (!canModifyScopedRecord(profile?.role, expense.shared)) {
      setActionError(new Error("You don't have permission to edit this record."));
      return;
    }
    setEditingExpense(expense);
    setEditDialogOpen(true);
  };

  const handleToggleVisibility = async (expense: Expense) => {
    if (!canToggleVisibility) return;
    setActionError(null);
    try {
      await updateDoc(doc(db, "expenses", expense.id), {
        shared: !expense.shared,
      });
      await refreshAll();
    } catch (err) {
      console.warn("Error toggling expense visibility:", err);
      setActionError(err);
    }
  };

  const triggerDelete = (id: string) => {
    setExpenseIdToDelete(id);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!expenseIdToDelete) return;
    const expenseData = activeItems.find((e) => e.id === expenseIdToDelete);
    if (!expenseData) return;
    if (!canModifyScopedRecord(profile?.role, expenseData.shared)) {
      setActionError(new Error("You don't have permission to delete this record."));
      setDeleteConfirmOpen(false);
      return;
    }

    setDeleting(true);
    setActionError(null);
    try {
      await deleteExpenseTransaction(expenseIdToDelete, expenseData);
      setDeleteConfirmOpen(false);
      setExpenseIdToDelete(null);
      await refreshAll();
    } catch (err) {
      console.warn("Error deleting expense:", err);
      setActionError(err);
      setDeleteConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const colCount = isAdmin ? 8 : 7;

  return (
    <NavLayout>
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <SearchInput
              value={search.searchInput}
              onChange={search.setSearchInput}
              onClear={search.clearSearch}
              loading={search.loading}
              placeholder="Search expenses, note, account..."
            />
            <DateFilterBar value={dateFilter} onChange={setDateFilter} />
            <div className="text-xs text-muted-foreground tabular-nums whitespace-nowrap px-1">
              {search.isSearching
                ? `${activeTotalCount} matching ${activeTotalCount === 1 ? "expense" : "expenses"}`
                : `${totalCount} ${totalCount === 1 ? "expense" : "expenses"}`}
            </div>
            {sortState && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={handleClearSort}
                className="gap-1 text-[11px] font-normal text-foreground"
                title="Clear sort"
              >
                <span>{formatSortLabel(sortState, "Amount")}</span>
                <X className="h-3 w-3 text-muted-foreground" />
              </Button>
            )}
          </div>
          <Button size="sm" onClick={() => setCreateDialogOpen(true)} className="shrink-0">
            <Plus className="h-3.5 w-3.5" />
            New Expense
          </Button>
        </div>

        {actionError !== null && (
          <DataErrorState
            error={actionError}
            context="expenses data"
            variant="banner"
            onDismiss={() => setActionError(null)}
          />
        )}

        <div className="rounded-lg border border-border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <SortableTableHead
                  label="Date"
                  field="date"
                  sort={sortState}
                  onToggle={handleToggleSort}
                  className="w-[108px]"
                />
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground">
                  Title
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground w-[100px]">
                  Type
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground">
                  Note
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground">
                  Account
                </TableHead>
                <SortableTableHead
                  label="Amount"
                  field="amount"
                  sort={sortState}
                  onToggle={handleToggleSort}
                  align="right"
                />
                {isAdmin && (
                  <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-center w-[96px]">
                    Visibility
                  </TableHead>
                )}
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right w-[80px]">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeLoading ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={colCount}
                    className="h-32 text-center text-xs text-muted-foreground"
                  >
                    <Loader2 className="h-4 w-4 animate-spin inline-block mr-2 align-middle" />
                    {search.isSearching
                      ? "Searching expenses..."
                      : sortState
                        ? "Sorting expenses..."
                        : "Loading expenses..."}
                  </TableCell>
                </TableRow>
              ) : activeError ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={colCount} className="p-0">
                    <DataErrorState
                      error={activeError}
                      context="expenses"
                      variant="inline"
                      onRetry={() =>
                        void (isClientMode ? search.retry() : refresh())
                      }
                      retrying={activeLoading}
                    />
                  </TableCell>
                </TableRow>
              ) : activeItems.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={colCount}
                    className="h-32 text-center text-xs text-muted-foreground"
                  >
                    {search.isSearching || hasDateFilter ? (
                      <div className="flex flex-col items-center gap-2">
                        <span>
                          {search.isSearching && hasDateFilter
                            ? `No expenses found matching "${search.debouncedQuery}" in the selected date range.`
                            : search.isSearching
                              ? `No expenses found matching "${search.debouncedQuery}".`
                              : "No expenses logged in the selected date range."}
                        </span>
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            search.clearSearch();
                            setDateFilter(INITIAL_DATE_FILTER);
                          }}
                        >
                          {search.isSearching && hasDateFilter
                            ? "Clear filters"
                            : search.isSearching
                              ? "Clear search"
                              : "Clear date filter"}
                        </Button>
                      </div>
                    ) : (
                      "No expenses logged."
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                activeItems.map((expense) => (
                  <TableRow key={expense.id}>
                    <TableCell className="px-3 py-2 text-[13px] text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatDate(expense.date)}
                    </TableCell>
                    <TableCell className="px-3 py-2 text-[13px] font-medium">
                      {expense.title}
                    </TableCell>
                    <TableCell className="px-3 py-2">
                      <Badge
                        variant="outline"
                        className={
                          expense.expenseType === "personal"
                            ? "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                            : "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium text-muted-foreground"
                        }
                      >
                        {expense.expenseType === "personal"
                          ? "Personal"
                          : "Business"}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className="px-3 py-2 text-[13px] text-muted-foreground max-w-[220px] truncate"
                      title={expense.note || undefined}
                    >
                      {expense.note || "—"}
                    </TableCell>
                    <TableCell className="px-3 py-2 text-[13px] text-muted-foreground">
                      {expense.accountName || "—"}
                    </TableCell>
                    <TableCell className="px-3 py-2 text-[13px] font-medium text-right tabular-nums">
                      Ks {expense.amount.toLocaleString()}
                    </TableCell>
                    {isAdmin && (
                      <TableCell className="px-3 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleVisibility(expense)}
                          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
                          title="Toggle visibility"
                        >
                          <Badge
                            variant="outline"
                            className={
                              expense.shared
                                ? "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-border bg-muted text-muted-foreground"
                            }
                          >
                            {expense.shared ? "Shared" : "Only Me"}
                          </Badge>
                        </button>
                      </TableCell>
                    )}
                    <TableCell className="px-3 py-2 text-right">
                      <div className="flex justify-end items-center gap-0.5">
                        <Button
                          onClick={() => handleOpenEdit(expense)}
                          size="icon-sm"
                          variant="ghost"
                          className="text-muted-foreground hover:text-foreground"
                          title="Edit expense"
                          aria-label="Edit expense"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          onClick={() => triggerDelete(expense.id)}
                          size="icon-sm"
                          variant="ghost"
                          className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          title="Delete expense"
                          aria-label="Delete expense"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {!activeLoading && !activeError && activeItems.length > 0 && (
            <PaginationControls
              page={activePage}
              pageSize={activePageSize}
              totalCount={activeTotalCount}
              onPageSizeChange={
                isClientMode ? search.setPageSize : setPageSize
              }
              onPrevPage={isClientMode ? search.prevPage : prevPage}
              onNextPage={isClientMode ? search.nextPage : nextPage}
              hasMore={activeHasMore}
              loading={activeLoading}
            />
          )}
        </div>
      </div>

      {createDialogOpen && (
        <ExpenseFormDialog
          key="create-expense"
          mode="create"
          open={createDialogOpen}
          onOpenChange={setCreateDialogOpen}
          accounts={visibleAccounts}
          defaultAccountId={defaultAccountId}
          userRole={profile?.role}
          userId={profile?.uid || ""}
          onSaved={refreshAll}
        />
      )}

      {editDialogOpen && editingExpense && (
        <ExpenseFormDialog
          key={editingExpense.id}
          mode="edit"
          expense={editingExpense}
          open={editDialogOpen}
          onOpenChange={(open) => {
            setEditDialogOpen(open);
            if (!open) setEditingExpense(null);
          }}
          accounts={visibleAccounts}
          defaultAccountId={defaultAccountId}
          userRole={profile?.role}
          userId={profile?.uid || ""}
          onSaved={refreshAll}
        />
      )}

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete Expense"
        description="This expense record will be permanently deleted. This action cannot be undone."
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </NavLayout>
  );
}
