"use client";

import React, { useCallback, useMemo, useState } from "react";
import { collection, orderBy, query } from "firebase/firestore";
import { Edit, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LoadingSpinner } from "@/components/loading-spinner";
import { NavLayout } from "@/components/nav-layout";
import { PaginationControls } from "@/components/pagination-controls";
import { ManageCategoriesDialog } from "@/components/products/manage-categories-dialog";
import { ProductFormDialog } from "@/components/products/product-form-dialog";
import { useAuth } from "@/context/auth-context";
import { useFirestoreCollection } from "@/hooks/use-firestore-collection";
import { useFirestorePagination } from "@/hooks/use-firestore-pagination";
import { db } from "@/lib/firebase";
import { formatCurrency } from "@/lib/format";
import { deleteProduct } from "@/services/catalog.service";
import type { Category, Product } from "@/types/catalog";

export default function ProductsPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const userId = profile?.uid || "";

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [productIdToDelete, setProductIdToDelete] = useState<string | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const categoriesQuery = useMemo(
    () =>
      profile
        ? query(collection(db, "categories"), orderBy("name", "asc"))
        : null,
    [profile]
  );
  const { items: categories } =
    useFirestoreCollection<Category>(categoriesQuery);

  const createProductsQuery = useCallback(
    () => query(collection(db, "products"), orderBy("createdAt", "desc")),
    []
  );

  const {
    items: products,
    loading,
    page,
    pageSize,
    setPageSize,
    totalCount,
    hasMore,
    nextPage,
    prevPage,
    refresh,
  } = useFirestorePagination<Product>(
    createProductsQuery,
    10,
    [],
    Boolean(profile)
  );

  const handleConfirmDelete = async () => {
    if (!productIdToDelete) return;
    setDeleting(true);
    try {
      await deleteProduct(productIdToDelete);
      setDeleteConfirmOpen(false);
      setProductIdToDelete(null);
      await refresh();
    } catch (err) {
      console.error("Error deleting product:", err);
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
              Product Catalog
            </h2>
            <p className="text-sm text-muted-foreground font-sans">
              Manage items offered for sale.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <ManageCategoriesDialog categories={categories} userId={userId} />
            <Button
              className="flex items-center gap-2"
              onClick={() => setCreateDialogOpen(true)}
            >
              <Plus className="h-4 w-4" /> Add Product
            </Button>
          </div>
        </div>

        <Card className="border border-border shadow-sm">
          <CardHeader className="p-4 sm:p-6 border-b border-border">
            <CardTitle className="text-md font-bold font-sans">
              Products List
            </CardTitle>
            <CardDescription className="text-xs font-sans">
              {totalCount} products total in database.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {loading ? (
              <LoadingSpinner />
            ) : products.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground font-sans text-sm">
                No products found. Add a product to get started.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Standard Price</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((product) => (
                    <TableRow key={product.id}>
                      <TableCell className="font-medium">
                        {product.name}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className="font-sans font-normal"
                        >
                          {product.category}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(product.price)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            onClick={() => {
                              setEditingProduct(product);
                              setEditDialogOpen(true);
                            }}
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 text-primary border-border"
                            title="Edit Product"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          {isAdmin && (
                            <Button
                              onClick={() => {
                                setProductIdToDelete(product.id);
                                setDeleteConfirmOpen(true);
                              }}
                              size="icon"
                              variant="outline"
                              className="h-8 w-8 text-destructive hover:bg-destructive/10 border-destructive/20"
                              title="Delete Product"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
          {!loading && products.length > 0 && (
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

      <ProductFormDialog
        mode="create"
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        categories={categories}
        userId={userId}
        onSaved={refresh}
      />

      <ProductFormDialog
        mode="edit"
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        product={editingProduct}
        categories={categories}
        userId={userId}
        onSaved={refresh}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete Product"
        description="Are you sure you want to permanently delete this product? This action cannot be undone."
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </NavLayout>
  );
}
