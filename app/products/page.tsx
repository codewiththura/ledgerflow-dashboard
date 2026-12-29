"use client";

import React, { useEffect, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/auth-context";
import { canDeleteProduct } from "@/lib/permissions";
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
  DialogTrigger,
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
import { PaginationControls } from "@/components/pagination-controls";
import { SearchInput } from "@/components/search-input";
import { useFirestorePagination } from "@/hooks/use-firestore-pagination";
import { useFirestoreSearch } from "@/hooks/use-firestore-search";
import { matchesProductSearch } from "@/lib/search-utils";
import { getActionErrorMessage } from "@/lib/firestore-error";
import { Loader2, Pencil, Plus, Tag, Trash2 } from "lucide-react";

interface Product {
  id: string;
  name: string;
  price: number;
  category: string;
  createdBy: string;
  createdAt: string;
}

interface CategoryItem {
  id: string;
  name: string;
}

interface ProductFormDialogProps {
  mode: "create" | "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: Product | null;
  categories: CategoryItem[];
  userId: string;
  onSaved: () => Promise<void>;
}

function ProductFormDialog({
  mode,
  open,
  onOpenChange,
  product,
  categories,
  userId,
  onSaved,
}: ProductFormDialogProps) {
  const isEdit = mode === "edit";

  const [name, setName] = useState(isEdit ? product?.name || "" : "");
  const [price, setPrice] = useState(
    isEdit && product ? product.price.toString() : ""
  );
  const [category, setCategory] = useState(
    isEdit ? product?.category || "" : ""
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsedPrice = parseFloat(price);

    if (!name.trim()) {
      setFormError("Product name is required.");
      return;
    }
    if (!category.trim()) {
      setFormError("Category is required.");
      return;
    }
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      setFormError("Price must be a positive number.");
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit && product) {
        await updateDoc(doc(db, "products", product.id), {
          name: name.trim(),
          price: parsedPrice,
          category: category.trim(),
        });
      } else {
        await addDoc(collection(db, "products"), {
          name: name.trim(),
          price: parsedPrice,
          category: category.trim(),
          createdBy: userId,
          createdAt: new Date().toISOString(),
        });
      }
      onOpenChange(false);
      await onSaved();
    } catch (err) {
      console.warn("Error saving product:", err);
      setFormError(
        getActionErrorMessage(
          err,
          isEdit ? "Failed to update product." : "Failed to save product."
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
        className="sm:max-w-[420px] p-0 gap-0 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]"
      >
        <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
          <DialogTitle className="text-sm font-semibold">
            {isEdit ? "Edit Product" : "New Product"}
          </DialogTitle>
        </DialogHeader>

        <form
          id="product-form"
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
            <RequiredLabel htmlFor="prod-name" required>
              Name
            </RequiredLabel>
            <Input
              id="prod-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Product name"
              required
            />
          </div>

          <div className="space-y-1.5">
            <RequiredLabel htmlFor="prod-category" required>
              Category
            </RequiredLabel>
            {categories.length === 0 ? (
              <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                Add a category first via Categories.
              </div>
            ) : (
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="prod-category" className="w-full">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.name}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="space-y-1.5">
            <RequiredLabel htmlFor="prod-price" required>
              Standard Price (Ks)
            </RequiredLabel>
            <Input
              id="prod-price"
              type="number"
              step="0.01"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0.00"
              className="text-right tabular-nums"
              required
            />
          </div>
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
            form="product-form"
            size="sm"
            disabled={submitting || categories.length === 0}
            className="flex-1 sm:flex-none h-10 sm:h-7"
          >
            {submitting
              ? "Saving..."
              : isEdit
                ? "Save Changes"
                : "Create Product"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface ManageCategoriesDialogProps {
  categories: CategoryItem[];
  userId: string;
}

function ManageCategoriesDialog({
  categories,
  userId,
}: ManageCategoriesDialogProps) {
  const [open, setOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!newCategoryName.trim()) {
      setError("Category name is required.");
      return;
    }

    setSaving(true);
    try {
      await addDoc(collection(db, "categories"), {
        name: newCategoryName.trim(),
        createdBy: userId,
        createdAt: new Date().toISOString(),
      });
      setNewCategoryName("");
    } catch (err) {
      console.warn("Error creating category:", err);
      setError(getActionErrorMessage(err, "Failed to save category."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, "categories", id));
    } catch (err) {
      console.warn("Error deleting category:", err);
      setError(getActionErrorMessage(err, "Failed to delete category."));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Tag className="h-3.5 w-3.5" />
          Categories
        </Button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="sm:max-w-[420px] p-0 gap-0 overflow-hidden flex flex-col max-h-[90dvh] sm:max-h-[85vh]"
      >
        <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
          <DialogTitle className="text-sm font-semibold">
            Manage Categories
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4">
          {error && (
            <Alert variant="destructive" className="py-2">
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleAdd} className="flex items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <RequiredLabel htmlFor="cat-name" required>
                Name
              </RequiredLabel>
              <Input
                id="cat-name"
                placeholder="Category name"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={saving} className="h-10 sm:h-8">
              <Plus className="h-3.5 w-3.5" />
              {saving ? "Adding" : "Add"}
            </Button>
          </form>

          <div className="border-t border-border pt-3">
            <div className="text-xs font-medium text-muted-foreground mb-2">
              Saved ({categories.length})
            </div>
            {categories.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                No categories saved.
              </div>
            ) : (
              <div className="divide-y divide-border border border-border rounded-md max-h-[240px] overflow-y-auto">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between px-3 py-2 text-[13px]"
                  >
                    <span className="font-medium truncate pr-2">
                      {cat.name}
                    </span>
                    <Button
                      type="button"
                      onClick={() => void handleDelete(cat.id)}
                      size="icon-sm"
                      variant="ghost"
                      disabled={deletingId !== null}
                      className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                      aria-label={`Delete ${cat.name}`}
                    >
                      {deletingId === cat.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="shrink-0 mx-0 mb-0 rounded-none border-t border-border bg-muted/30 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 flex-row justify-end">
          <Button
            variant="outline"
            size="sm"
            className="w-full sm:w-auto h-10 sm:h-7"
            onClick={() => setOpen(false)}
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function ProductsPage() {
  const { profile } = useAuth();
  const isAdmin = canDeleteProduct(profile?.role);

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [productIdToDelete, setProductIdToDelete] = useState<string | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);

  useEffect(() => {
    if (!profile) return;
    const q = query(collection(db, "categories"), orderBy("name", "asc"));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: CategoryItem[] = [];
        snapshot.forEach((d) => {
          list.push({ id: d.id, name: d.data().name });
        });
        setCategories(list);
      },
      (err) => {
        console.warn("Categories subscription error:", err);
        setActionError(err);
      }
    );
  }, [profile]);

  const createProductsQuery = React.useCallback(() => {
    return query(collection(db, "products"), orderBy("createdAt", "desc"));
  }, []);

  const {
    items: products,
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
  } = useFirestorePagination<Product>(createProductsQuery, 10, [], !!profile);

  const search = useFirestoreSearch<Product>({
    createQuery: createProductsQuery,
    matcher: matchesProductSearch,
    deps: [],
    enabled: !!profile,
    pageSizeDefault: 10,
  });

  const activeItems = search.isSearching ? search.items : products;
  const activeLoading = search.isSearching ? search.loading : loading;
  const activeError = search.isSearching ? search.error : error;
  const activePage = search.isSearching ? search.page : page;
  const activePageSize = search.isSearching ? search.pageSize : pageSize;
  const activeTotalCount = search.isSearching ? search.totalCount : totalCount;
  const activeHasMore = search.isSearching ? search.hasMore : hasMore;

  const refreshAll = React.useCallback(async () => {
    await Promise.allSettled([refresh(), search.invalidateCache()]);
  }, [refresh, search]);

  const handleOpenEdit = (product: Product) => {
    setEditingProduct(product);
    setEditDialogOpen(true);
  };

  const triggerDelete = (id: string) => {
    if (!canDeleteProduct(profile?.role)) return;
    setProductIdToDelete(id);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!productIdToDelete) return;
    if (!canDeleteProduct(profile?.role)) {
      setActionError(new Error("Only administrators can delete products."));
      setDeleteConfirmOpen(false);
      return;
    }
    setDeleting(true);
    setActionError(null);
    try {
      await deleteDoc(doc(db, "products", productIdToDelete));
      setDeleteConfirmOpen(false);
      setProductIdToDelete(null);
      await refreshAll();
    } catch (err) {
      console.warn("Error deleting product:", err);
      setActionError(err);
      setDeleteConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <NavLayout>
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
            <SearchInput
              value={search.searchInput}
              onChange={search.setSearchInput}
              onClear={search.clearSearch}
              loading={search.loading}
              placeholder="Search products, category, price..."
            />
            <div className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
              {search.isSearching
                ? `${activeTotalCount} matching ${activeTotalCount === 1 ? "product" : "products"}`
                : `${totalCount} ${totalCount === 1 ? "product" : "products"}`}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ManageCategoriesDialog
              categories={categories}
              userId={profile?.uid || ""}
            />
            <Button size="sm" onClick={() => setCreateDialogOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New Product
            </Button>
          </div>
        </div>

        {actionError !== null && (
          <DataErrorState
            error={actionError}
            context="products data"
            variant="banner"
            onDismiss={() => setActionError(null)}
          />
        )}

        <div className="rounded-lg border border-border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground">
                  Product
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground w-[180px]">
                  Category
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right w-[160px]">
                  Price
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right w-[80px]">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeLoading ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={4}
                    className="h-32 text-center text-xs text-muted-foreground"
                  >
                    <Loader2 className="h-4 w-4 animate-spin inline-block mr-2 align-middle" />
                    {search.isSearching
                      ? "Searching products..."
                      : "Loading products..."}
                  </TableCell>
                </TableRow>
              ) : activeError ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={4} className="p-0">
                    <DataErrorState
                      error={activeError}
                      context="products"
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
                    colSpan={4}
                    className="h-32 text-center text-xs text-muted-foreground"
                  >
                    {search.isSearching ? (
                      <div className="flex flex-col items-center gap-2">
                        <span>
                          No products found matching &quot;{search.debouncedQuery}&quot;.
                        </span>
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={search.clearSearch}
                        >
                          Clear search
                        </Button>
                      </div>
                    ) : (
                      "No products added."
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                activeItems.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell className="px-3 py-2 text-[13px] font-medium">
                      {product.name}
                    </TableCell>
                    <TableCell className="px-3 py-2">
                      <Badge
                        variant="secondary"
                        className="rounded-md px-1.5 py-0 h-5 text-[11px] font-medium"
                      >
                        {product.category}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2 text-[13px] font-medium text-right tabular-nums">
                      Ks {product.price.toLocaleString()}
                    </TableCell>
                    <TableCell className="px-3 py-2 text-right">
                      <div className="flex justify-end items-center gap-0.5">
                        <Button
                          onClick={() => handleOpenEdit(product)}
                          size="icon-sm"
                          variant="ghost"
                          className="text-muted-foreground hover:text-foreground"
                          title="Edit product"
                          aria-label="Edit product"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {isAdmin && (
                          <Button
                            onClick={() => triggerDelete(product.id)}
                            size="icon-sm"
                            variant="ghost"
                            className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            title="Delete product"
                            aria-label="Delete product"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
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
        <ProductFormDialog
          key="create-product"
          mode="create"
          open={createDialogOpen}
          onOpenChange={setCreateDialogOpen}
          categories={categories}
          userId={profile?.uid || ""}
          onSaved={refreshAll}
        />
      )}

      {editDialogOpen && editingProduct && (
        <ProductFormDialog
          key={editingProduct.id}
          mode="edit"
          product={editingProduct}
          open={editDialogOpen}
          onOpenChange={(open) => {
            setEditDialogOpen(open);
            if (!open) setEditingProduct(null);
          }}
          categories={categories}
          userId={profile?.uid || ""}
          onSaved={refreshAll}
        />
      )}

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete Product"
        description="This product will be permanently deleted. This action cannot be undone."
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </NavLayout>
  );
}
