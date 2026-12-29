"use client";

import React, { useState } from "react";
import { addDoc, collection, deleteDoc, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { RequiredLabel } from "@/components/required-label";
import { getActionErrorMessage } from "@/lib/firestore-error";
import { Loader2, Plus, Tag, Trash2 } from "lucide-react";
import type { DiscountItem } from "./types";

interface ManageDiscountsDialogProps {
  discounts: DiscountItem[];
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
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = parseFloat(value);
    if (!name.trim()) {
      setError("Discount name is required.");
      return;
    }
    if (isNaN(parsed) || parsed <= 0) {
      setError("Value must be a positive number.");
      return;
    }

    setSaving(true);
    try {
      await addDoc(collection(db, "discounts"), {
        name: name.trim(),
        value: parsed,
        createdBy: userId,
        createdAt: new Date().toISOString(),
      });
      setName("");
      setValue("");
    } catch (err) {
      console.warn("Error creating discount:", err);
      setError(getActionErrorMessage(err, "Failed to save discount."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, "discounts", id));
    } catch (err) {
      console.warn("Error deleting discount:", err);
      setError(getActionErrorMessage(err, "Failed to delete discount."));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Tag className="h-3.5 w-3.5" />
          Discounts
        </Button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="sm:max-w-[440px] p-0 gap-0 overflow-hidden flex flex-col max-h-[90dvh] sm:max-h-[85vh]"
      >
        <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
          <DialogTitle className="text-sm font-semibold">
            Manage Discounts
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4">
          {error && (
            <Alert variant="destructive" className="py-2">
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:flex sm:items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <RequiredLabel htmlFor="discount-name" required>
                Name
              </RequiredLabel>
              <Input
                id="discount-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Bundle discount"
                required
              />
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1 sm:w-28 space-y-1.5">
                <RequiredLabel htmlFor="discount-value" required>
                  Amount (Ks)
                </RequiredLabel>
                <Input
                  id="discount-value"
                  type="number"
                  min="1"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="0"
                  className="text-right tabular-nums"
                  required
                />
              </div>
              <Button type="submit" disabled={saving} className="h-10 sm:h-8">
                <Plus className="h-3.5 w-3.5" />
                {saving ? "Adding" : "Add"}
              </Button>
            </div>
          </form>

          <div className="border-t border-border pt-3">
            <div className="text-xs font-medium text-muted-foreground mb-2">
              Saved ({discounts.length})
            </div>
            {discounts.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                No discounts saved.
              </div>
            ) : (
              <div className="divide-y divide-border border border-border rounded-md max-h-[240px] overflow-y-auto">
                {discounts.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between px-3 py-2 text-[13px]"
                  >
                    <div className="min-w-0 truncate pr-2">
                      <span className="font-medium text-foreground">
                        {d.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Ks {d.value.toLocaleString()}
                      </span>
                      <Button
                        type="button"
                        onClick={() => void handleDelete(d.id)}
                        size="icon-sm"
                        variant="ghost"
                        disabled={deletingId !== null}
                        className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        aria-label={`Delete ${d.name}`}
                      >
                        {deletingId === d.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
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
