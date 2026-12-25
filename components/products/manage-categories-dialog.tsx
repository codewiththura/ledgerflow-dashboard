"use client";

import React, { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { createCategory, deleteCategory } from "@/services/catalog.service";
import type { Category } from "@/types/catalog";

interface ManageCategoriesDialogProps {
  categories: Category[];
  userId: string;
}

export function ManageCategoriesDialog({
  categories,
  userId,
}: ManageCategoriesDialogProps) {
  const [open, setOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!newCategoryName.trim()) {
      setError("Category name is required.");
      return;
    }

    setSaving(true);
    try {
      await createCategory(newCategoryName, userId);
      setNewCategoryName("");
    } catch (err) {
      console.error("Error creating category:", err);
      setError("Failed to save category.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteCategory(id);
    } catch (err) {
      console.error("Error deleting category:", err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="flex items-center gap-2">
          Manage Categories
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Manage Categories</DialogTitle>
          <DialogDescription>
            Create or delete product categories.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <form onSubmit={handleAdd} className="flex gap-2">
            <Input
              placeholder="Category name"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              required
            />
            <Button type="submit" disabled={saving}>
              {saving ? "Adding..." : "Add"}
            </Button>
          </form>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="border-t border-border pt-4">
            <span className="font-bold text-xs text-muted-foreground uppercase tracking-wider block mb-2">
              Category List
            </span>
            {categories.length === 0 ? (
              <div className="text-xs text-muted-foreground py-4 text-center">
                No categories created.
              </div>
            ) : (
              <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex justify-between items-center bg-muted/40 p-2 rounded border border-border"
                  >
                    <span className="font-medium text-sm">{cat.name}</span>
                    <Button
                      onClick={() => handleDelete(cat.id)}
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      aria-label={`Delete ${cat.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => setOpen(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
