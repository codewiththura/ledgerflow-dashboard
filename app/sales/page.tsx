"use client";

import React, { useEffect, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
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
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DataErrorState } from "@/components/data-error-state";
import { DateFilterBar } from "@/components/date-filter-bar";
import { PaginationControls } from "@/components/pagination-controls";
import { SearchInput } from "@/components/search-input";
import { SortableTableHead } from "@/components/sortable-table-head";
import { useFirestorePagination } from "@/hooks/use-firestore-pagination";
import { useFirestoreSearch } from "@/hooks/use-firestore-search";
import { matchesSaleSearch } from "@/lib/search-utils";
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
  deleteSaleTransaction,
  initializeDefaultAccounts,
} from "@/lib/accounts-db";
import { filterAccountsForRole } from "@/lib/account-access";
import {
  canChangeVisibility,
  canModifyScopedRecord,
  isAdminRole,
  requiresSharedScope,
} from "@/lib/permissions";
import { Eye, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { ManageDiscountsDialog } from "@/components/sales/manage-discounts-dialog";
import { ManageServicesDialog } from "@/components/sales/manage-services-dialog";
import { SaleDetailsDialog } from "@/components/sales/sale-details-dialog";
import { SaleFormDialog } from "@/components/sales/sale-form-dialog";
import type {
  AccountOption,
  DiscountItem,
  ProductCatalogItem,
  Sale,
  ServiceCatalogItem,
} from "@/components/sales/types";

function getServicePaymentStatus(sale: Sale) {
  const installments = sale.installments || [];
  const totalInst = installments.length;
  const paidInst = installments.filter((i) => i.status === "Paid").length;

  if (totalInst > 0 && paidInst === totalInst) {
    return {
      label: "Paid",
      className:
        "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    };
  }
  if (paidInst === 0) {
    return {
      label: "Unpaid",
      className:
        "border-destructive/20 bg-destructive/10 text-destructive",
    };
  }
  return {
    label: `Partial ${paidInst}/${totalInst}`,
    className:
      "border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  };
}

export default function SalesPage() {
  const { profile } = useAuth();
  const { defaultAccountId, formatDate } = useSettings();
  const isAdmin = isAdminRole(profile?.role);
  const canToggleVisibility = canChangeVisibility(profile?.role);

  const [productsCatalog, setProductsCatalog] = useState<ProductCatalogItem[]>(
    []
  );
  const [predefinedDiscounts, setPredefinedDiscounts] = useState<
    DiscountItem[]
  >([]);
  const [servicesCatalog, setServicesCatalog] = useState<ServiceCatalogItem[]>(
    []
  );
  const [accounts, setAccounts] = useState<AccountOption[]>([]);

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [saleIdToDelete, setSaleIdToDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(
    INITIAL_DATE_FILTER
  );
  const [sortState, setSortState] = useState<SortState | null>(null);

  useEffect(() => {
    if (!profile) return;
    const q = query(collection(db, "discounts"), orderBy("name", "asc"));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: DiscountItem[] = [];
        snapshot.forEach((d) => {
          const data = d.data();
          list.push({ id: d.id, name: data.name, value: data.value });
        });
        setPredefinedDiscounts(list);
      },
      (err) => {
        console.warn("Discounts subscription error:", err);
        setActionError(err);
      }
    );
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    const q = query(collection(db, "services"), orderBy("name", "asc"));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: ServiceCatalogItem[] = [];
        snapshot.forEach((d) => {
          const data = d.data();
          list.push({
            id: d.id,
            name: data.name,
            serviceType: data.serviceType,
            basePrice: data.basePrice,
          });
        });
        setServicesCatalog(list);
      },
      (err) => {
        console.warn("Services subscription error:", err);
        setActionError(err);
      }
    );
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    let initialized = false;
    const q = query(collection(db, "accounts"), orderBy("name", "asc"));
    return onSnapshot(
      q,
      (snapshot) => {
        if (isAdmin && snapshot.empty && !initialized) {
          initialized = true;
          void initializeDefaultAccounts(profile.uid);
        }
        const list: AccountOption[] = [];
        snapshot.forEach((d) => {
          const data = d.data();
          list.push({ id: d.id, name: data.name, status: data.status });
        });
        setAccounts(list);
      },
      (err) => {
        console.warn("Accounts subscription error:", err);
        setActionError(err);
      }
    );
  }, [profile, isAdmin]);

  const visibleAccounts = React.useMemo(
    () => filterAccountsForRole(accounts, profile?.role, defaultAccountId),
    [accounts, profile?.role, defaultAccountId]
  );

  useEffect(() => {
    if (!createDialogOpen && !editDialogOpen) return;
    const fetchProducts = async () => {
      try {
        const q = query(collection(db, "products"), orderBy("name", "asc"));
        const snap = await getDocs(q);
        const list: ProductCatalogItem[] = [];
        snap.forEach((d) => {
          const data = d.data();
          list.push({ id: d.id, name: data.name, price: data.price });
        });
        setProductsCatalog(list);
      } catch (err) {
        console.warn("Error fetching products catalog:", err);
        setActionError(err);
      }
    };
    fetchProducts();
  }, [createDialogOpen, editDialogOpen]);

  const resolvedDateRange = React.useMemo(
    () => resolveDateRange(dateFilter),
    [dateFilter]
  );
  const filterStartDate = resolvedDateRange?.start || "";
  const filterEndDate = resolvedDateRange?.end || "";
  const hasDateFilter = resolvedDateRange !== null;

  const createSalesQuery = React.useCallback(() => {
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
    return query(collection(db, "sales"), ...constraints);
  }, [profile, filterStartDate, filterEndDate]);

  const {
    items: sales,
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
  } = useFirestorePagination<Sale>(
    createSalesQuery,
    10,
    [profile?.role, filterStartDate, filterEndDate],
    !!profile
  );

  const sortSalesList = React.useCallback(
    (list: Sale[]) =>
      sortRecords(
        list,
        sortState,
        (s) => s.date,
        (s) => s.total,
        (s) => s.createdAt || ""
      ),
    [sortState]
  );

  const search = useFirestoreSearch<Sale>({
    createQuery: createSalesQuery,
    matcher: matchesSaleSearch,
    sort: sortSalesList,
    forceClientMode: sortState !== null,
    deps: [profile?.role, filterStartDate, filterEndDate],
    enabled: !!profile,
    pageSizeDefault: 10,
  });

  const sortedSales = React.useMemo(
    () => sortSalesList(sales),
    [sales, sortSalesList]
  );

  const isClientMode = search.isClientMode;
  const activeItems = isClientMode ? search.items : sortedSales;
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

  const handleOpenEdit = (sale: Sale) => {
    if (!canModifyScopedRecord(profile?.role, sale.shared)) {
      setActionError(new Error("You don't have permission to edit this record."));
      return;
    }
    setEditingSale(sale);
    setEditDialogOpen(true);
  };

  const handleOpenView = (sale: Sale) => {
    setSelectedSale(sale);
    setViewDialogOpen(true);
  };

  const handleToggleVisibility = async (sale: Sale) => {
    if (!canToggleVisibility) return;
    setActionError(null);
    try {
      await updateDoc(doc(db, "sales", sale.id), { shared: !sale.shared });
      await refreshAll();
    } catch (err) {
      console.warn("Error toggling sale visibility:", err);
      setActionError(err);
    }
  };

  const handleTriggerDelete = (id: string) => {
    setSaleIdToDelete(id);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!saleIdToDelete) return;
    setDeleting(true);
    setActionError(null);
    try {
      const saleToDelete = activeItems.find((s) => s.id === saleIdToDelete);
      if (saleToDelete) {
        if (!canModifyScopedRecord(profile?.role, saleToDelete.shared)) {
          throw new Error("You don't have permission to delete this record.");
        }
        const saleWithAccount: Sale = { ...saleToDelete };
        if (!saleWithAccount.accountId) {
          const matchedAcc = accounts.find(
            (a) => a.name === saleToDelete.transactionMethod
          );
          if (matchedAcc) {
            saleWithAccount.accountId = matchedAcc.id;
          }
        }
        await deleteSaleTransaction(saleIdToDelete, saleWithAccount);
      } else {
        await deleteDoc(doc(db, "sales", saleIdToDelete));
      }
      setDeleteConfirmOpen(false);
      setSaleIdToDelete(null);
      await refreshAll();
    } catch (err) {
      console.warn("Error deleting sale record:", err);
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
              placeholder="Search sales, customer, item, note..."
            />
            <DateFilterBar value={dateFilter} onChange={setDateFilter} />
            <div className="text-xs text-muted-foreground tabular-nums whitespace-nowrap px-1">
              {search.isSearching
                ? `${activeTotalCount} matching ${activeTotalCount === 1 ? "sale" : "sales"}`
                : `${totalCount} ${totalCount === 1 ? "sale" : "sales"}`}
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
                <span>{formatSortLabel(sortState, "Total")}</span>
                <X className="h-3 w-3 text-muted-foreground" />
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ManageDiscountsDialog
              discounts={predefinedDiscounts}
              userId={profile?.uid || ""}
            />
            <ManageServicesDialog
              services={servicesCatalog}
              userId={profile?.uid || ""}
            />
            <Button size="sm" onClick={() => setCreateDialogOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New Sale
            </Button>
          </div>
        </div>

        {actionError !== null && (
          <DataErrorState
            error={actionError}
            context="sales data"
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
                  Customer
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground">
                  Item
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground">
                  Transaction
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground">
                  Account
                </TableHead>
                <SortableTableHead
                  label="Total"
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
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right w-[104px]">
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
                      ? "Searching sales..."
                      : sortState
                        ? "Sorting sales..."
                        : "Loading sales..."}
                  </TableCell>
                </TableRow>
              ) : activeError ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={colCount} className="p-0">
                    <DataErrorState
                      error={activeError}
                      context="sales"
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
                            ? `No sales found matching "${search.debouncedQuery}" in the selected date range.`
                            : search.isSearching
                              ? `No sales found matching "${search.debouncedQuery}".`
                              : "No sales recorded in the selected date range."}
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
                      "No sales recorded."
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                activeItems.map((sale) => {
                  const isService = sale.saleType === "service";
                  const itemLabel = isService
                    ? sale.serviceName || "—"
                    : sale.products && sale.products.length > 0
                      ? sale.products.length > 1
                        ? `${sale.products[0].name} +${sale.products.length - 1}`
                        : sale.products[0].name
                      : "—";
                  const itemTitle = isService
                    ? sale.serviceName
                    : sale.products?.map((p) => p.name).join(", ");
                  const paymentStatus = isService
                    ? getServicePaymentStatus(sale)
                    : null;
                  const paidSum =
                    isService && sale.installments
                      ? sale.installments
                          .filter((i) => i.status === "Paid")
                          .reduce((sum, i) => sum + i.amount, 0)
                      : 0;

                  return (
                    <TableRow key={sale.id}>
                      <TableCell className="px-3 py-2 text-[13px] text-muted-foreground tabular-nums whitespace-nowrap">
                        {formatDate(sale.date)}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-[13px] font-medium max-w-[160px] truncate">
                        {sale.customerSocialName || "—"}
                      </TableCell>
                      <TableCell
                        className="px-3 py-2 text-[13px] text-muted-foreground max-w-[160px] truncate"
                        title={itemTitle}
                      >
                        {itemLabel}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-[13px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-medium truncate max-w-[180px]">
                            {sale.transactionName}
                          </span>
                          {isService ? (
                            <>
                              <Badge
                                variant="secondary"
                                className="rounded-md px-1.5 py-0 h-5 text-[11px] font-medium shrink-0"
                              >
                                Service
                              </Badge>
                              {paymentStatus && (
                                <Badge
                                  variant="outline"
                                  className={`rounded-md px-1.5 py-0 h-5 text-[11px] font-medium shrink-0 ${paymentStatus.className}`}
                                >
                                  {paymentStatus.label}
                                </Badge>
                              )}
                            </>
                          ) : (
                            <Badge
                              variant="outline"
                              className="rounded-md px-1.5 py-0 h-5 text-[11px] font-medium text-muted-foreground shrink-0"
                            >
                              Product
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-2 text-[13px] text-muted-foreground">
                        {sale.transactionMethod || "—"}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-[13px] text-right tabular-nums">
                        <div className="font-medium text-foreground">
                          Ks {sale.total.toLocaleString()}
                        </div>
                        {isService && sale.installments && paidSum !== sale.total && (
                          <div className="text-[11px] text-muted-foreground">
                            Paid {paidSum.toLocaleString()}
                          </div>
                        )}
                        {sale.discountAmount ? (
                          <div className="text-[11px] text-destructive">
                            -{sale.discountAmount.toLocaleString()} disc
                          </div>
                        ) : null}
                      </TableCell>
                      {isAdmin && (
                        <TableCell className="px-3 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleVisibility(sale)}
                            className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
                            title="Toggle visibility"
                          >
                            <Badge
                              variant="outline"
                              className={
                                sale.shared
                                  ? "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                  : "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-border bg-muted text-muted-foreground"
                              }
                            >
                              {sale.shared ? "Shared" : "Only Me"}
                            </Badge>
                          </button>
                        </TableCell>
                      )}
                      <TableCell className="px-3 py-2 text-right">
                        <div className="flex justify-end items-center gap-0.5">
                          <Button
                            onClick={() => handleOpenView(sale)}
                            size="icon-sm"
                            variant="ghost"
                            className="text-muted-foreground hover:text-foreground"
                            title="View details"
                            aria-label="View sale details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            onClick={() => handleOpenEdit(sale)}
                            size="icon-sm"
                            variant="ghost"
                            className="text-muted-foreground hover:text-foreground"
                            title="Edit sale"
                            aria-label="Edit sale"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            onClick={() => handleTriggerDelete(sale.id)}
                            size="icon-sm"
                            variant="ghost"
                            className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            title="Delete sale"
                            aria-label="Delete sale"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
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
        <SaleFormDialog
          key="create-sale"
          mode="create"
          open={createDialogOpen}
          onOpenChange={setCreateDialogOpen}
          accounts={visibleAccounts}
          allAccounts={accounts}
          defaultAccountId={defaultAccountId}
          productsCatalog={productsCatalog}
          servicesCatalog={servicesCatalog}
          discounts={predefinedDiscounts}
          userRole={profile?.role}
          userId={profile?.uid || ""}
          onSaved={refreshAll}
        />
      )}

      {editDialogOpen && editingSale && (
        <SaleFormDialog
          key={editingSale.id}
          mode="edit"
          sale={editingSale}
          open={editDialogOpen}
          onOpenChange={(open) => {
            setEditDialogOpen(open);
            if (!open) setEditingSale(null);
          }}
          accounts={visibleAccounts}
          allAccounts={accounts}
          defaultAccountId={defaultAccountId}
          productsCatalog={productsCatalog}
          servicesCatalog={servicesCatalog}
          discounts={predefinedDiscounts}
          userRole={profile?.role}
          userId={profile?.uid || ""}
          onSaved={refreshAll}
        />
      )}

      <SaleDetailsDialog
        sale={selectedSale}
        open={viewDialogOpen}
        onOpenChange={setViewDialogOpen}
        accounts={visibleAccounts}
        allAccounts={accounts}
        defaultAccountId={defaultAccountId}
        onSaleUpdated={setSelectedSale}
        onEdit={handleOpenEdit}
        onRefresh={refreshAll}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete Sale"
        description="This sale record will be permanently deleted. This action cannot be undone."
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </NavLayout>
  );
}
