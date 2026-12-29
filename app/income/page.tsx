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
import { useFirestorePagination } from "@/hooks/use-firestore-pagination";
import { useFirestoreSearch } from "@/hooks/use-firestore-search";
import { matchesIncomeSearch } from "@/lib/search-utils";
import {
  INITIAL_DATE_FILTER,
  resolveDateRange,
  type DateFilterValue,
} from "@/lib/date-filter-utils";
import {
  type Income,
  validateIncomeInput,
  canManageIncome,
} from "@/lib/income-utils";
import {
  type Account,
  createIncomeTransaction,
  updateIncomeTransaction,
  deleteIncomeTransaction,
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
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";

interface IncomeFormDialogProps {
  mode: "create" | "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  income?: Income | null;
  accounts: Account[];
  defaultAccountId?: string;
  userRole?: string;
  userId: string;
  userEmail: string;
  onSaved: () => Promise<void>;
}

function IncomeFormDialog({
  mode,
  open,
  onOpenChange,
  income,
  accounts,
  defaultAccountId,
  userRole,
  userId,
  userEmail,
  onSaved,
}: IncomeFormDialogProps) {
  const isEdit = mode === "edit";
  const canToggleVisibility = canChangeVisibility(userRole);

  const [title, setTitle] = useState(isEdit ? income?.title || "" : "");
  const [amount, setAmount] = useState(
    isEdit && income ? income.amount.toString() : ""
  );
  const [accountId, setAccountId] = useState(
    isEdit
      ? income?.accountId || ""
      : getDefaultAccountIdForRole(accounts, userRole, defaultAccountId)
  );
  const [incomeType, setIncomeType] = useState<
    "business" | "personal" | "other"
  >(isEdit ? income?.incomeType || "business" : "business");
  const [date, setDate] = useState(
    isEdit
      ? income?.date || new Date().toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0]
  );
  const [note, setNote] = useState(isEdit ? income?.note || "" : "");
  const [visibility, setVisibility] = useState<"Shared" | "Only Me">(
    isEdit ? (income?.shared ? "Shared" : "Only Me") : "Shared"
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

    const validation = validateIncomeInput({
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
      if (isEdit && income) {
        const isShared = enforceSharedVisibility(
          userRole,
          visibility === "Shared"
        );
        await updateIncomeTransaction(
          income.id,
          {
            title: title.trim(),
            amount: validation.parsedAmount,
            accountId: activeAccountId,
            date,
            incomeType,
            note: note.trim(),
            shared: isShared,
            updatedAt: new Date().toISOString(),
            updatedBy: userId,
          },
          income
        );
      } else {
        const isShared = enforceSharedVisibility(
          userRole,
          visibility === "Shared"
        );
        await createIncomeTransaction(
          {
            title: title.trim(),
            amount: validation.parsedAmount,
            date,
            incomeType,
            note: note.trim(),
            shared: isShared,
            createdBy: userId,
            createdByEmail: userEmail,
            createdAt: new Date().toISOString(),
          },
          activeAccountId
        );
      }

      onOpenChange(false);
      await onSaved();
    } catch (err: unknown) {
      console.warn("Error saving income:", err);
      setFormError(
        err instanceof Error
          ? err.message
          : isEdit
            ? "Failed to update income."
            : "Failed to save income."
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
            {isEdit ? "Edit Income" : "New Income"}
          </DialogTitle>
        </DialogHeader>

        <form
          id="income-form"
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
            <RequiredLabel htmlFor="inc-title" required>
              Title
            </RequiredLabel>
            <Input
              id="inc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Consulting fee, capital injection"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <RequiredLabel htmlFor="inc-amount" required>
                Amount (Ks)
              </RequiredLabel>
              <Input
                id="inc-amount"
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
              <RequiredLabel htmlFor="inc-date" required>
                Date
              </RequiredLabel>
              <Input
                id="inc-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="tabular-nums"
                required
              />
            </div>

            <div className="space-y-1.5">
              <RequiredLabel htmlFor="inc-account" required>
                Account
              </RequiredLabel>
              <Select value={activeAccountId} onValueChange={setAccountId}>
                <SelectTrigger id="inc-account" className="w-full">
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
              <RequiredLabel htmlFor="inc-type" required>
                Type
              </RequiredLabel>
              <Select
                value={incomeType}
                onValueChange={(val: "business" | "personal" | "other") =>
                  setIncomeType(val)
                }
              >
                <SelectTrigger id="inc-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="business">Business</SelectItem>
                  <SelectItem value="personal">Personal</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <RequiredLabel htmlFor="inc-note">Note</RequiredLabel>
            <Input
              id="inc-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note"
            />
          </div>

          {canToggleVisibility && (
            <div className="space-y-1.5">
              <RequiredLabel htmlFor="inc-visibility" required>
                Visibility
              </RequiredLabel>
              <Select
                value={visibility}
                onValueChange={(val: "Shared" | "Only Me") =>
                  setVisibility(val)
                }
              >
                <SelectTrigger id="inc-visibility" className="w-full">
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
            form="income-form"
            size="sm"
            disabled={submitting}
            className="flex-1 sm:flex-none h-10 sm:h-7"
          >
            {submitting
              ? "Saving..."
              : isEdit
                ? "Save Changes"
                : "Create Income"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function getIncomeTypeBadge(type?: Income["incomeType"]) {
  if (type === "personal") {
    return {
      label: "Personal",
      className:
        "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    };
  }
  if (type === "other") {
    return {
      label: "Other",
      className:
        "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400",
    };
  }
  return {
    label: "Business",
    className:
      "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium text-muted-foreground",
  };
}

export default function IncomePage() {
  const { profile } = useAuth();
  const { defaultAccountId, formatDate } = useSettings();
  const isAdmin = isAdminRole(profile?.role);
  const canToggleVisibility = canChangeVisibility(profile?.role);
  const isAuthorized = canManageIncome(profile?.role);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [incomeToDelete, setIncomeToDelete] = useState<Income | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(
    INITIAL_DATE_FILTER
  );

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

  const createIncomesQuery = React.useCallback(() => {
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
    return query(collection(db, "incomes"), ...constraints);
  }, [profile, filterStartDate, filterEndDate]);

  const {
    items: incomes,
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
  } = useFirestorePagination<Income>(
    createIncomesQuery,
    10,
    [profile?.role, filterStartDate, filterEndDate],
    !!profile
  );

  const sortIncomesList = React.useCallback((list: Income[]) => {
    return [...list].sort((a, b) => {
      const dateCompare = b.date.localeCompare(a.date);
      if (dateCompare !== 0) return dateCompare;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });
  }, []);

  const search = useFirestoreSearch<Income>({
    createQuery: createIncomesQuery,
    matcher: matchesIncomeSearch,
    sort: sortIncomesList,
    deps: [profile?.role, filterStartDate, filterEndDate],
    enabled: !!profile,
    pageSizeDefault: 10,
  });

  const sortedIncomes = React.useMemo(
    () => sortIncomesList(incomes),
    [incomes, sortIncomesList]
  );

  const activeItems = search.isSearching ? search.items : sortedIncomes;
  const activeLoading = search.isSearching ? search.loading : loading;
  const activeError = search.isSearching ? search.error : error;
  const activePage = search.isSearching ? search.page : page;
  const activePageSize = search.isSearching ? search.pageSize : pageSize;
  const activeTotalCount = search.isSearching ? search.totalCount : totalCount;
  const activeHasMore = search.isSearching ? search.hasMore : hasMore;

  const refreshAll = React.useCallback(async () => {
    await Promise.allSettled([refresh(), search.invalidateCache()]);
  }, [refresh, search]);

  const handleOpenEdit = (income: Income) => {
    if (!canModifyScopedRecord(profile?.role, income.shared)) {
      setActionError(new Error("You don't have permission to edit this record."));
      return;
    }
    setEditingIncome(income);
    setEditDialogOpen(true);
  };

  const handleToggleVisibility = async (income: Income) => {
    if (!canToggleVisibility) return;
    setActionError(null);
    try {
      await updateDoc(doc(db, "incomes", income.id), {
        shared: !income.shared,
      });
      await refreshAll();
    } catch (err) {
      console.warn("Error toggling income visibility:", err);
      setActionError(err);
    }
  };

  const triggerDelete = (income: Income) => {
    setIncomeToDelete(income);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!incomeToDelete) return;
    if (!canModifyScopedRecord(profile?.role, incomeToDelete.shared)) {
      setActionError(new Error("You don't have permission to delete this record."));
      setDeleteConfirmOpen(false);
      return;
    }
    setDeleting(true);
    setActionError(null);
    try {
      await deleteIncomeTransaction(incomeToDelete.id, incomeToDelete);
      setDeleteConfirmOpen(false);
      setIncomeToDelete(null);
      await refreshAll();
    } catch (err: unknown) {
      console.warn("Error deleting income:", err);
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
              placeholder="Search income, note, account, type..."
            />
            <DateFilterBar value={dateFilter} onChange={setDateFilter} />
            <div className="text-xs text-muted-foreground tabular-nums whitespace-nowrap px-1">
              {search.isSearching
                ? `${activeTotalCount} matching ${activeTotalCount === 1 ? "income" : "incomes"}`
                : `${totalCount} ${totalCount === 1 ? "income" : "incomes"}`}
            </div>
          </div>
          <Button
            size="sm"
            onClick={() => setCreateDialogOpen(true)}
            className="shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            New Income
          </Button>
        </div>

        {actionError !== null && (
          <DataErrorState
            error={actionError}
            context="income data"
            variant="banner"
            onDismiss={() => setActionError(null)}
          />
        )}

        <div className="rounded-lg border border-border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground w-[108px]">
                  Date
                </TableHead>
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
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right">
                  Amount
                </TableHead>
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
                      ? "Searching income..."
                      : "Loading income..."}
                  </TableCell>
                </TableRow>
              ) : activeError ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={colCount} className="p-0">
                    <DataErrorState
                      error={activeError}
                      context="income records"
                      variant="inline"
                      onRetry={() =>
                        void (search.isSearching ? search.retry() : refresh())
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
                            ? `No income found matching "${search.debouncedQuery}" in the selected date range.`
                            : search.isSearching
                              ? `No income found matching "${search.debouncedQuery}".`
                              : "No income logged in the selected date range."}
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
                      "No income logged."
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                activeItems.map((income) => {
                  const typeBadge = getIncomeTypeBadge(income.incomeType);
                  return (
                    <TableRow key={income.id}>
                      <TableCell className="px-3 py-2 text-[13px] text-muted-foreground tabular-nums whitespace-nowrap">
                        {formatDate(income.date)}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-[13px] font-medium">
                        {income.title}
                      </TableCell>
                      <TableCell className="px-3 py-2">
                        <Badge
                          variant="outline"
                          className={typeBadge.className}
                        >
                          {typeBadge.label}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className="px-3 py-2 text-[13px] text-muted-foreground max-w-[220px] truncate"
                        title={income.note || undefined}
                      >
                        {income.note || "—"}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-[13px] text-muted-foreground">
                        {income.accountName || "—"}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-[13px] font-medium text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                        Ks {income.amount.toLocaleString()}
                      </TableCell>
                      {isAdmin && (
                        <TableCell className="px-3 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleVisibility(income)}
                            className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
                            title="Toggle visibility"
                          >
                            <Badge
                              variant="outline"
                              className={
                                income.shared
                                  ? "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                  : "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-border bg-muted text-muted-foreground"
                              }
                            >
                              {income.shared ? "Shared" : "Only Me"}
                            </Badge>
                          </button>
                        </TableCell>
                      )}
                      <TableCell className="px-3 py-2 text-right">
                        {isAuthorized && (
                          <div className="flex justify-end items-center gap-0.5">
                            <Button
                              onClick={() => handleOpenEdit(income)}
                              size="icon-sm"
                              variant="ghost"
                              className="text-muted-foreground hover:text-foreground"
                              title="Edit income"
                              aria-label="Edit income"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              onClick={() => triggerDelete(income)}
                              size="icon-sm"
                              variant="ghost"
                              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                              title="Delete income"
                              aria-label="Delete income"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          {!activeLoading && !activeError && activeItems.length > 0 && (
            <PaginationControls
              page={activePage}
              pageSize={activePageSize}
              totalCount={activeTotalCount}
              onPageSizeChange={
                search.isSearching ? search.setPageSize : setPageSize
              }
              onPrevPage={search.isSearching ? search.prevPage : prevPage}
              onNextPage={search.isSearching ? search.nextPage : nextPage}
              hasMore={activeHasMore}
              loading={activeLoading}
            />
          )}
        </div>
      </div>

      {createDialogOpen && (
        <IncomeFormDialog
          key="create-income"
          mode="create"
          open={createDialogOpen}
          onOpenChange={setCreateDialogOpen}
          accounts={visibleAccounts}
          defaultAccountId={defaultAccountId}
          userRole={profile?.role}
          userId={profile?.uid || ""}
          userEmail={profile?.email || ""}
          onSaved={refreshAll}
        />
      )}

      {editDialogOpen && editingIncome && (
        <IncomeFormDialog
          key={editingIncome.id}
          mode="edit"
          income={editingIncome}
          open={editDialogOpen}
          onOpenChange={(open) => {
            setEditDialogOpen(open);
            if (!open) setEditingIncome(null);
          }}
          accounts={visibleAccounts}
          defaultAccountId={defaultAccountId}
          userRole={profile?.role}
          userId={profile?.uid || ""}
          userEmail={profile?.email || ""}
          onSaved={refreshAll}
        />
      )}

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete Income"
        description={`This income record (${incomeToDelete?.title || ""}) will be permanently deleted and subtracted from ${incomeToDelete?.accountName || "the account"} balance.`}
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </NavLayout>
  );
}
