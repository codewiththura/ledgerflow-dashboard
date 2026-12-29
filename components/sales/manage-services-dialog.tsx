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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { RequiredLabel } from "@/components/required-label";
import { getActionErrorMessage } from "@/lib/firestore-error";
import { Briefcase, Loader2, Plus, Trash2 } from "lucide-react";
import { SERVICE_TYPES, type ServiceCatalogItem } from "./types";

interface ManageServicesDialogProps {
  services: ServiceCatalogItem[];
  userId: string;
}

export function ManageServicesDialog({
  services,
  userId,
}: ManageServicesDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [serviceType, setServiceType] = useState<string>("Mentorship");
  const [price, setPrice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedPrice = parseFloat(price);
    if (!name.trim()) {
      setError("Service name is required.");
      return;
    }
    if (!serviceType) {
      setError("Service type is required.");
      return;
    }
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      setError("Price must be a positive number.");
      return;
    }

    setSaving(true);
    try {
      await addDoc(collection(db, "services"), {
        name: name.trim(),
        serviceType,
        basePrice: parsedPrice,
        createdBy: userId,
        createdAt: new Date().toISOString(),
      });
      setName("");
      setPrice("");
    } catch (err) {
      console.warn("Error creating service template:", err);
      setError(getActionErrorMessage(err, "Failed to save service template."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, "services", id));
    } catch (err) {
      console.warn("Error deleting service template:", err);
      setError(getActionErrorMessage(err, "Failed to delete service template."));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Briefcase className="h-3.5 w-3.5" />
          Services
        </Button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="sm:max-w-[460px] p-0 gap-0 overflow-hidden flex flex-col max-h-[90dvh] sm:max-h-[85vh]"
      >
        <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
          <DialogTitle className="text-sm font-semibold">
            Manage Services
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4">
          {error && (
            <Alert variant="destructive" className="py-2">
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleAdd} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <RequiredLabel htmlFor="svc-type" required>
                  Type
                </RequiredLabel>
                <Select value={serviceType} onValueChange={setServiceType}>
                  <SelectTrigger id="svc-type" className="w-full">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {SERVICE_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <RequiredLabel htmlFor="svc-price" required>
                  Base Price (Ks)
                </RequiredLabel>
                <Input
                  id="svc-price"
                  type="number"
                  min="1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0"
                  className="text-right tabular-nums"
                  required
                />
              </div>
            </div>

            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1.5">
                <RequiredLabel htmlFor="svc-name" required>
                  Name
                </RequiredLabel>
                <Input
                  id="svc-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Advanced JS Mentorship"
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
              Templates ({services.length})
            </div>
            {services.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                No service templates saved.
              </div>
            ) : (
              <div className="divide-y divide-border border border-border rounded-md max-h-[240px] overflow-y-auto">
                {services.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between px-3 py-2 text-[13px]"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="font-medium text-foreground truncate">
                        {s.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {s.serviceType}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Ks {s.basePrice.toLocaleString()}
                      </span>
                      <Button
                        type="button"
                        onClick={() => void handleDelete(s.id)}
                        size="icon-sm"
                        variant="ghost"
                        disabled={deletingId !== null}
                        className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        aria-label={`Delete ${s.name}`}
                      >
                        {deletingId === s.id ? (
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
