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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RequiredLabel } from "@/components/required-label";
import { SERVICE_TYPES } from "@/components/sales/constants";
import {
  createServiceTemplate,
  deleteServiceTemplate,
} from "@/services/catalog.service";
import type { ServiceTemplate } from "@/types/catalog";

interface ManageServicesDialogProps {
  services: ServiceTemplate[];
  userId: string;
}

export function ManageServicesDialog({
  services,
  userId,
}: ManageServicesDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [serviceType, setServiceType] = useState("Mentorship");
  const [price, setPrice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError("Service base price must be a valid positive number.");
      return;
    }

    setSaving(true);
    try {
      await createServiceTemplate(name, serviceType, parsedPrice, userId);
      setName("");
      setPrice("");
    } catch (err) {
      console.error("Error creating service template:", err);
      setError("Failed to save service template.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteServiceTemplate(id);
    } catch (err) {
      console.error("Error deleting service template:", err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="flex items-center gap-2">
          Manage Services
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[95vw] sm:max-w-[450px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Manage Service Catalog</DialogTitle>
          <DialogDescription>
            Add or delete predefined service templates.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4 font-sans text-sm">
          {error && (
            <Alert variant="destructive">
              <AlertTitle>Error</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleAdd} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <RequiredLabel htmlFor="newServiceType" required>
                  Type
                </RequiredLabel>
                <Select value={serviceType} onValueChange={setServiceType}>
                  <SelectTrigger id="newServiceType" className="h-9">
                    <SelectValue placeholder="Select Type" />
                  </SelectTrigger>
                  <SelectContent>
                    {SERVICE_TYPES.map((st) => (
                      <SelectItem key={st.value} value={st.value}>
                        {st.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <RequiredLabel htmlFor="newServicePrice" required>
                  Price (Ks)
                </RequiredLabel>
                <Input
                  id="newServicePrice"
                  type="number"
                  min="1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="300000"
                  className="h-9"
                  required
                />
              </div>
            </div>

            <div className="flex gap-2 items-end">
              <div className="flex-1 space-y-1">
                <RequiredLabel htmlFor="newServiceName" required>
                  Service Template Name
                </RequiredLabel>
                <Input
                  id="newServiceName"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="E.g. Advanced JS Mentorship"
                  className="h-9"
                  required
                />
              </div>
              <Button type="submit" disabled={saving} className="h-9 px-3">
                Add
              </Button>
            </div>
          </form>

          <div className="border-t border-border pt-4">
            <span className="font-bold text-xs text-muted-foreground uppercase tracking-wider block mb-2">
              Services Catalog Templates
            </span>
            {services.length === 0 ? (
              <div className="text-xs text-muted-foreground py-2 italic text-center">
                No service templates created.
              </div>
            ) : (
              <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                {services.map((s) => (
                  <div
                    key={s.id}
                    className="flex justify-between items-center bg-muted/40 p-2 rounded border border-border"
                  >
                    <div className="flex flex-col">
                      <span className="font-medium text-xs sm:text-sm">
                        {s.name}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {s.serviceType} • {s.basePrice.toLocaleString()} Ks
                      </span>
                    </div>
                    <Button
                      onClick={() => handleDelete(s.id)}
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      aria-label={`Delete ${s.name}`}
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
