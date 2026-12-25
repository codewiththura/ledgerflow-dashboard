"use client";

import React, { useState } from "react";
import { Trash2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { RequiredLabel } from "@/components/required-label";
import { createDiscount, deleteDiscount } from "@/services/catalog.service";
import type { Discount } from "@/types/catalog";

interface ManageDiscountsDialogProps {
  discounts: Discount[];
  userId: string;
}

export function ManageDiscountsDialog({
  discounts,
  userId,
}: ManageDiscountsDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = parseFloat(value);
    if (!name.trim()) {
      setError("Discount name is required.");
      return;
    }
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError("Discount value must be a valid positive number.");
      return;
    }

    setSaving(true);
    try {
      await createDiscount(name, parsed, userId);
      setName("");
      setValue("");
    } catch (err) {
      console.error("Error creating discount:", err);
      setError("Failed to save discount.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDiscount(id);
    } catch (err) {
      console.error("Error deleting discount:", err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="flex items-center gap-2">
          Manage Discounts
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[95vw] sm:max-w-[450px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Manage Predefined Discounts</DialogTitle>
          <DialogDescription>
            Add or delete predefined discounts.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4 font-sans text-sm">
          {error && (
            <Alert variant="destructive">
              <AlertTitle>Error</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleAdd} className="flex gap-2 items-end">
            <div className="flex-1 space-y-1">
              <RequiredLabel htmlFor="newDiscountName" required>
                Name
              </RequiredLabel>
              <Input
                id="newDiscountName"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="E.g. Bundle Discount"
                required
              />
            </div>
            <div className="w-28 space-y-1">
              <RequiredLabel htmlFor="newDiscountValue" required>
                Value (Ks)
              </RequiredLabel>
              <Input
                id="newDiscountValue"
                type="number"
                min="1"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="9000"
                required
              />
            </div>
            <Button type="submit" disabled={saving} className="h-9 px-3">
              Add
            </Button>
          </form>

          <div className="border-t border-border pt-4">
            <span className="font-bold text-xs text-muted-foreground uppercase tracking-wider block mb-2">
              Discounts List
            </span>
            {discounts.length === 0 ? (
              <div className="text-xs text-muted-foreground py-2 italic text-center">
                No predefined discounts created.
              </div>
            ) : (
              <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                {discounts.map((d) => (
                  <div
                    key={d.id}
                    className="flex justify-between items-center bg-muted/40 p-2 rounded border border-border"
                  >
                    <div>
                      <span className="font-medium">{d.name}</span>
                      <span className="text-xs text-muted-foreground ml-2">
                        ({d.value.toLocaleString()} Ks)
                      </span>
                    </div>
                    <Button
                      onClick={() => handleDelete(d.id)}
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      aria-label={`Delete ${d.name}`}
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
