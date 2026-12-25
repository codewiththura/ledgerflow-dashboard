"use client";

import React, { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RequiredLabel } from "@/components/required-label";
import { createProduct, updateProduct } from "@/services/catalog.service";
import type { Category, Product } from "@/types/catalog";

interface ProductFormDialogProps {
  mode: "create" | "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: Product | null;
  categories: Category[];
  userId: string;
  onSaved: () => Promise<void>;
}

function ProductFormBody({
  mode,
  product,
  categories,
  userId,
  onClose,
  onSaved,
}: Omit<ProductFormDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
}) {
  const isEdit = mode === "edit" && Boolean(product);
  const [name, setName] = useState(isEdit && product ? product.name : "");
  const [price, setPrice] = useState(
    isEdit && product ? product.price.toString() : ""
  );
  const [category, setCategory] = useState(
    isEdit && product ? product.category : ""
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedPrice = parseFloat(price);

    if (!name.trim()) {
      setError("Product name is required.");
      return;
    }
    if (!category.trim()) {
      setError("Category is required.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError("Price must be a valid positive number.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        price: parsedPrice,
        category: category.trim(),
      };
      if (isEdit && product) {
        await updateProduct(product.id, payload);
      } else {
        await createProduct({ ...payload, createdBy: userId });
      }
      onClose();
      await onSaved();
    } catch (err) {
      console.error(
        isEdit ? "Error updating product:" : "Error creating product:",
        err
      );
      setError(
        isEdit ? "Failed to update product." : "Failed to save product."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const idPrefix = isEdit ? "edit-" : "";

  return (
    <form onSubmit={handleSubmit} className="space-y-4 py-4">
      {error && (
        <Alert variant="destructive">
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-2">
        <RequiredLabel htmlFor={`${idPrefix}name`} required>
          Product Name
        </RequiredLabel>
        <Input
          id={`${idPrefix}name`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Product Name"
          required
        />
      </div>
      <div className="space-y-2">
        <RequiredLabel htmlFor={`${idPrefix}category`} required>
          Category
        </RequiredLabel>
        {categories.length === 0 ? (
          <div className="text-xs text-yellow-600 bg-yellow-50 p-2 rounded border border-yellow-200">
            No categories created. Please add one first using &quot;Manage
            Categories&quot;.
          </div>
        ) : (
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger id={`${idPrefix}category`}>
              <SelectValue placeholder="Select Category" />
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
      <div className="space-y-2">
        <RequiredLabel htmlFor={`${idPrefix}price`} required>
          Standard Price
        </RequiredLabel>
        <Input
          id={`${idPrefix}price`}
          type="number"
          step="0.01"
          min="0"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="0.00"
          required
        />
      </div>
      <DialogFooter className="pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={submitting || categories.length === 0}
        >
          {submitting
            ? "Saving..."
            : isEdit
              ? "Save Changes"
              : "Save Product"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ProductFormDialog(props: ProductFormDialogProps) {
  const { mode, open, onOpenChange, product } = props;
  const isEdit = mode === "edit";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit Product" : "Add New Product"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update the details of the product."
              : "Enter details for the new product."}
          </DialogDescription>
        </DialogHeader>
        {open && (!isEdit || product) && (
          <ProductFormBody
            key={`${mode}-${product?.id ?? "new"}`}
            {...props}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
