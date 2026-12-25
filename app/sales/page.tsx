"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { LoadingSpinner } from "@/components/loading-spinner";
import { NavLayout } from "@/components/nav-layout";
import { PaginationControls } from "@/components/pagination-controls";
import { ManageDiscountsDialog } from "@/components/sales/manage-discounts-dialog";
import { ManageServicesDialog } from "@/components/sales/manage-services-dialog";
import { SaleDetailsDialog } from "@/components/sales/sale-details-dialog";
import { SaleFormDialog } from "@/components/sales/sale-form-dialog";
import { SalesTable } from "@/components/sales/sales-table";
import { useAuth } from "@/context/auth-context";
import { useAccounts } from "@/hooks/use-accounts";
import { useFirestoreCollection } from "@/hooks/use-firestore-collection";
import { useFirestorePagination } from "@/hooks/use-firestore-pagination";
import { db } from "@/lib/firebase";
import { sortByDateDescThenCreatedAtDesc } from "@/lib/format";
import { resolveSaleAccountId } from "@/lib/sales-utils";
import { initializeDefaultAccounts } from "@/services/accounts.service";
import { fetchProductsCatalog } from "@/services/catalog.service";
import {
  deleteSaleDocumentOnly,
  deleteSaleTransaction,
  toggleSaleVisibility,
} from "@/services/sales.service";
import type {
  Discount,
  ProductCatalogItem,
  ServiceTemplate,
} from "@/types/catalog";
import type { Sale } from "@/types/transaction";

export default function SalesPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const userId = profile?.uid || "";

  const [productsCatalog, setProductsCatalog] = useState<ProductCatalogItem[]>(
    []
  );
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [saleIdToDelete, setSaleIdToDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Real-time accounts & auto-init defaults
  const { accounts } = useAccounts(Boolean(profile));

  useEffect(() => {
    if (profile?.uid) {
      initializeDefaultAccounts(profile.uid);
    }
  }, [profile?.uid]);

  // Real-time discounts & service templates
  const discountsQuery = useMemo(
    () =>
      profile
        ? query(collection(db, "discounts"), orderBy("name", "asc"))
        : null,
    [profile]
  );
  const { items: predefinedDiscounts } =
    useFirestoreCollection<Discount>(discountsQuery);

  const servicesQuery = useMemo(
    () =>
      profile
        ? query(collection(db, "services"), orderBy("name", "asc"))
        : null,
    [profile]
  );
  const { items: servicesCatalog } =
    useFirestoreCollection<ServiceTemplate>(servicesQuery);

  // Fetch products catalog when opening create or edit modal
  useEffect(() => {
    if (!createDialogOpen && !editDialogOpen) return;
    fetchProductsCatalog()
      .then(setProductsCatalog)
      .catch((err) => console.error("Error fetching products catalog:", err));
  }, [createDialogOpen, editDialogOpen]);

  // Paginated sales
  const createSalesQuery = useCallback(() => {
    if (!profile || profile.role === "admin") {
      return query(collection(db, "sales"), orderBy("date", "desc"));
    }
    return query(
      collection(db, "sales"),
      where("shared", "==", true),
      orderBy("date", "desc")
    );
  }, [profile]);

  const {
    items: sales,
    loading,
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
    [profile?.role],
    Boolean(profile)
  );

  const sortedSales = useMemo(
    () => sortByDateDescThenCreatedAtDesc(sales),
    [sales]
  );

  const handleOpenEdit = useCallback((sale: Sale) => {
    setEditingSale(sale);
    setEditDialogOpen(true);
  }, []);

  const handleOpenView = useCallback((sale: Sale) => {
    setSelectedSale(sale);
    setViewDialogOpen(true);
  }, []);

  const handleToggleVisibility = useCallback(
    async (sale: Sale) => {
      if (!isAdmin) return;
      try {
        await toggleSaleVisibility(sale.id, sale.shared);
        await refresh();
      } catch (err) {
        console.error("Error toggling sale visibility:", err);
      }
    },
    [isAdmin, refresh]
  );

  const triggerDelete = useCallback((id: string) => {
    setSaleIdToDelete(id);
    setDeleteConfirmOpen(true);
  }, []);

  const handleConfirmDelete = async () => {
    if (!saleIdToDelete) return;
    setDeleting(true);
    try {
      const saleToDelete = sales.find((s) => s.id === saleIdToDelete);
      if (saleToDelete) {
        await deleteSaleTransaction(saleIdToDelete, {
          ...saleToDelete,
          accountId: resolveSaleAccountId(saleToDelete, accounts),
        });
      } else {
        await deleteSaleDocumentOnly(saleIdToDelete);
      }
      setDeleteConfirmOpen(false);
      setSaleIdToDelete(null);
      await refresh();
    } catch (err) {
      console.error("Error deleting sale record:", err);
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
              Sales List
            </h2>
            <p className="text-sm text-muted-foreground font-sans">
              Record and view customer transaction data.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ManageDiscountsDialog
              discounts={predefinedDiscounts}
              userId={userId}
            />
            <ManageServicesDialog services={servicesCatalog} userId={userId} />
            <Button
              className="flex items-center gap-2"
              onClick={() => setCreateDialogOpen(true)}
            >
              <Plus className="h-4 w-4" /> Add Sale
            </Button>
          </div>
        </div>

        <Card className="border border-border shadow-sm">
          <CardHeader className="p-2 sm:p-6 border-b border-border">
            <CardTitle className="text-md font-bold font-sans">
              Sales Log
            </CardTitle>
            <CardDescription className="text-xs font-sans">
              {totalCount} transactions stored.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {loading ? (
              <LoadingSpinner />
            ) : sortedSales.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground font-sans text-sm">
                No sales transactions found.
              </div>
            ) : (
              <SalesTable
                sales={sortedSales}
                isAdmin={isAdmin}
                onView={handleOpenView}
                onEdit={handleOpenEdit}
                onDelete={triggerDelete}
                onToggleVisibility={handleToggleVisibility}
              />
            )}
          </CardContent>
          {!loading && sortedSales.length > 0 && (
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

      <SaleFormDialog
        mode="create"
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        accounts={accounts}
        productsCatalog={productsCatalog}
        predefinedDiscounts={predefinedDiscounts}
        servicesCatalog={servicesCatalog}
        isAdmin={isAdmin}
        userId={userId}
        onSaved={refresh}
      />

      <SaleFormDialog
        mode="edit"
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        sale={editingSale}
        accounts={accounts}
        productsCatalog={productsCatalog}
        predefinedDiscounts={predefinedDiscounts}
        servicesCatalog={servicesCatalog}
        isAdmin={isAdmin}
        userId={userId}
        onSaved={refresh}
      />

      <SaleDetailsDialog
        sale={selectedSale}
        open={viewDialogOpen}
        onOpenChange={setViewDialogOpen}
        accounts={accounts}
        onSaleUpdated={setSelectedSale}
        onRefresh={refresh}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete Sale Record"
        description="Are you sure you want to permanently delete this sale record? This action cannot be undone."
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </NavLayout>
  );
}
