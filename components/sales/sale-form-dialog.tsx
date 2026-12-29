"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RequiredLabel } from "@/components/required-label";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import {
  createSaleTransaction,
  updateSaleTransaction,
  type Installment,
} from "@/lib/accounts-db";
import { getActionErrorMessage } from "@/lib/firestore-error";
import {
  canChangeVisibility,
  enforceSharedVisibility,
} from "@/lib/permissions";
import {
  CUSTOMER_CHANNELS,
  SERVICE_TYPES,
  type AccountOption,
  type DiscountItem,
  type ProductCatalogItem,
  type ProductItem,
  type Sale,
  type SalePayload,
  type ServiceCatalogItem,
} from "./types";

interface SaleFormDialogProps {
  mode: "create" | "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sale?: Sale | null;
  accounts: AccountOption[];
  allAccounts?: AccountOption[];
  defaultAccountId?: string;
  productsCatalog: ProductCatalogItem[];
  servicesCatalog: ServiceCatalogItem[];
  discounts: DiscountItem[];
  userRole?: string;
  userId: string;
  onSaved: () => Promise<void>;
}

interface LineItemDraft {
  productId: string;
  price: string;
  quantity: string;
}

function getTodayDate() {
  return new Date().toISOString().split("T")[0];
}

function resolveDiscountAmount(
  discountType: string,
  discountAmount: string,
  discounts: DiscountItem[]
): number {
  if (discountType === "Custom") {
    return parseFloat(discountAmount) || 0;
  }
  if (discountType !== "None") {
    const selected = discounts.find((d) => d.id === discountType);
    return selected ? selected.value : 0;
  }
  return 0;
}

function syncInstallmentsList(
  totalPrice: number,
  plan: "2" | "3" | "custom",
  customCountStr: string,
  currentInsts: Installment[]
): Installment[] {
  const count =
    plan === "2" ? 2 : plan === "3" ? 3 : parseInt(customCountStr, 10) || 2;
  if (count <= 0) return [];

  const baseAmount = Math.floor(totalPrice / count);
  const remainder = totalPrice - baseAmount * count;

  const result: Installment[] = [];
  for (let i = 0; i < count; i++) {
    const id = (i + 1).toString();
    const amt = i === count - 1 ? baseAmount + remainder : baseAmount;
    const existing = currentInsts.find((inst) => inst.id === id);
    if (existing) {
      result.push({ ...existing, amount: amt });
    } else {
      result.push({ id, amount: amt, status: "Pending" });
    }
  }
  return result;
}

function resolveInitialDiscount(
  sale: Sale | null | undefined,
  discounts: DiscountItem[]
): { type: string; amount: string } {
  if (!sale || !sale.discountAmount) {
    return { type: "None", amount: "0" };
  }
  if (sale.discountName === "Custom Discount") {
    return { type: "Custom", amount: sale.discountAmount.toString() };
  }
  const matched = discounts.find((d) => d.name === sale.discountName);
  if (matched) {
    return { type: matched.id, amount: matched.value.toString() };
  }
  return { type: "Custom", amount: sale.discountAmount.toString() };
}

export function SaleFormDialog({
  mode,
  open,
  onOpenChange,
  sale,
  accounts,
  allAccounts,
  defaultAccountId,
  productsCatalog,
  servicesCatalog,
  discounts,
  userRole,
  userId,
  onSaved,
}: SaleFormDialogProps) {
  const isEdit = mode === "edit";
  const lookupAccounts = allAccounts ?? accounts;

  const initialDiscount = isEdit
    ? resolveInitialDiscount(sale, discounts)
    : { type: "None", amount: "0" };

  const matchedAccount = isEdit
    ? lookupAccounts.find(
        (a) => a.name === sale?.transactionMethod || a.id === sale?.accountId
      )
    : undefined;

  const [saleType, setSaleType] = useState<"product" | "service">(
    isEdit ? sale?.saleType || "product" : "product"
  );
  const [customerName, setCustomerName] = useState(
    isEdit ? sale?.customerSocialName || "" : ""
  );
  const [customerEmail, setCustomerEmail] = useState(
    isEdit ? sale?.customerEmail || "" : ""
  );
  const [customerChannel, setCustomerChannel] = useState(
    isEdit ? sale?.customerChannel || "facebook" : "facebook"
  );
  const [transactionName, setTransactionName] = useState(
    isEdit ? sale?.transactionName || "" : ""
  );
  const resolvedDefaultAccountId =
    defaultAccountId && accounts.some((a) => a.id === defaultAccountId)
      ? defaultAccountId
      : accounts[0]?.id || "";

  const [transactionMethod, setTransactionMethod] = useState(
    isEdit
      ? sale?.accountId || matchedAccount?.id || ""
      : resolvedDefaultAccountId
  );
  const [date, setDate] = useState(
    isEdit ? sale?.date || getTodayDate() : getTodayDate()
  );
  const [visibility, setVisibility] = useState<"Shared" | "Only Me">(
    isEdit ? (sale?.shared ? "Shared" : "Only Me") : "Only Me"
  );
  const [discountType, setDiscountType] = useState(initialDiscount.type);
  const [discountAmount, setDiscountAmount] = useState(initialDiscount.amount);
  const [note, setNote] = useState(isEdit ? sale?.note || "" : "");

  const [saleItems, setSaleItems] = useState<LineItemDraft[]>(() => {
    if (isEdit && sale?.products && sale.products.length > 0) {
      return sale.products.map((p) => ({
        productId: p.productId,
        price: p.price.toString(),
        quantity: p.quantity.toString(),
      }));
    }
    return [{ productId: "", price: "", quantity: "1" }];
  });

  const [serviceType, setServiceType] = useState(
    isEdit ? sale?.serviceType || "Mentorship" : "Mentorship"
  );
  const [serviceName, setServiceName] = useState(
    isEdit ? sale?.serviceName || "" : ""
  );
  const [servicePrice, setServicePrice] = useState(
    isEdit && sale?.saleType === "service"
      ? (sale.subtotal || sale.total || 0).toString()
      : ""
  );
  const [paymentType, setPaymentType] = useState<"Full" | "Partial">(
    isEdit ? sale?.paymentType || "Full" : "Full"
  );
  const [installmentPlan, setInstallmentPlan] = useState<"2" | "3" | "custom">(
    isEdit ? sale?.installmentPlan || "2" : "2"
  );
  const [customInstallmentCount, setCustomInstallmentCount] = useState(
    isEdit && sale?.installmentPlan === "custom" && sale.installments
      ? sale.installments.length.toString()
      : "4"
  );
  const [installments, setInstallments] = useState<Installment[]>(() => {
    if (isEdit && sale?.saleType === "service" && sale.installments) {
      return sale.installments;
    }
    return [];
  });

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeAccountId = transactionMethod || resolvedDefaultAccountId;

  const subtotal =
    saleType === "service"
      ? parseFloat(servicePrice) || 0
      : saleItems.reduce(
          (sum, item) =>
            sum + (parseFloat(item.price) || 0) * (parseInt(item.quantity, 10) || 0),
          0
        );

  const activeDiscountVal = resolveDiscountAmount(
    discountType,
    discountAmount,
    discounts
  );
  const total = Math.max(0, subtotal - activeDiscountVal);

  const resyncPartialInstallments = (
    nextTotal: number,
    nextPlan: "2" | "3" | "custom",
    nextCustomCount: string,
    prevInsts: Installment[]
  ) => {
    const cleanPrev =
      prevInsts.length === 1 && prevInsts[0].id === "1" ? [] : prevInsts;
    return syncInstallmentsList(nextTotal, nextPlan, nextCustomCount, cleanPrev);
  };

  const handleServicePriceChange = (val: string) => {
    setServicePrice(val);
    if (paymentType === "Partial" && installmentPlan !== "custom") {
      const nextSub = parseFloat(val) || 0;
      const nextTotal = Math.max(0, nextSub - activeDiscountVal);
      setInstallments((prev) =>
        resyncPartialInstallments(
          nextTotal,
          installmentPlan,
          customInstallmentCount,
          prev
        )
      );
    }
  };

  const handleDiscountTypeChange = (val: string) => {
    setDiscountType(val);
    let nextDiscStr = discountAmount;
    if (val === "None") {
      nextDiscStr = "0";
    } else if (val !== "Custom") {
      const selected = discounts.find((d) => d.id === val);
      nextDiscStr = selected ? selected.value.toString() : "0";
    }
    setDiscountAmount(nextDiscStr);

    if (
      saleType === "service" &&
      paymentType === "Partial" &&
      installmentPlan !== "custom"
    ) {
      const nextDisc = resolveDiscountAmount(val, nextDiscStr, discounts);
      const nextTotal = Math.max(0, subtotal - nextDisc);
      setInstallments((prev) =>
        resyncPartialInstallments(
          nextTotal,
          installmentPlan,
          customInstallmentCount,
          prev
        )
      );
    }
  };

  const handleDiscountAmountChange = (val: string) => {
    setDiscountAmount(val);
    if (
      saleType === "service" &&
      paymentType === "Partial" &&
      installmentPlan !== "custom"
    ) {
      const nextDisc = parseFloat(val) || 0;
      const nextTotal = Math.max(0, subtotal - nextDisc);
      setInstallments((prev) =>
        resyncPartialInstallments(
          nextTotal,
          installmentPlan,
          customInstallmentCount,
          prev
        )
      );
    }
  };

  const handlePaymentTypeChange = (val: "Full" | "Partial") => {
    setPaymentType(val);
    if (val === "Partial") {
      setInstallments((prev) =>
        resyncPartialInstallments(
          total,
          installmentPlan,
          customInstallmentCount,
          prev
        )
      );
    }
  };

  const handleInstallmentPlanChange = (val: "2" | "3" | "custom") => {
    setInstallmentPlan(val);
    setInstallments((prev) =>
      resyncPartialInstallments(total, val, customInstallmentCount, prev)
    );
  };

  const handleCustomCountChange = (val: string) => {
    setCustomInstallmentCount(val);
    setInstallments((prev) =>
      resyncPartialInstallments(total, "custom", val, prev)
    );
  };

  const handleProductSelect = (index: number, productId: string) => {
    const selectedProd = productsCatalog.find((p) => p.id === productId);
    if (!selectedProd) return;

    const existingIndex = saleItems.findIndex(
      (item, idx) => item.productId === productId && idx !== index
    );

    if (existingIndex !== -1) {
      const next = [...saleItems];
      const existingQty = parseInt(next[existingIndex].quantity, 10) || 1;
      const currentQty = parseInt(next[index].quantity, 10) || 1;
      next[existingIndex] = {
        ...next[existingIndex],
        quantity: (existingQty + currentQty).toString(),
      };
      next.splice(index, 1);
      setSaleItems(next);
    } else {
      const next = [...saleItems];
      next[index] = {
        ...next[index],
        productId,
        price: selectedProd.price.toString(),
      };
      setSaleItems(next);
    }
  };

  const handleItemChange = (
    index: number,
    key: "price" | "quantity",
    value: string
  ) => {
    setSaleItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [key]: value } : item))
    );
  };

  const handleTemplateSelect = (val: string) => {
    if (val === "custom") return;
    const selected = servicesCatalog.find((s) => s.id === val);
    if (!selected) return;
    setServiceType(selected.serviceType);
    setServiceName(selected.name);
    handleServicePriceChange(selected.basePrice.toString());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!transactionName.trim()) {
      setFormError("Transaction name is required.");
      return;
    }
    if (!date) {
      setFormError("Date is required.");
      return;
    }

    let preparedProducts: ProductItem[] = [];
    let finalInstallments: Installment[] = [];

    if (saleType === "product") {
      const merged: Record<string, ProductItem> = {};
      for (const item of saleItems) {
        if (!item.productId) {
          setFormError("Select a product for every row.");
          return;
        }
        const pPrice = parseFloat(item.price);
        const pQty = parseInt(item.quantity, 10);
        if (isNaN(pPrice) || pPrice < 0) {
          setFormError("Price must be a valid non-negative number.");
          return;
        }
        if (isNaN(pQty) || pQty <= 0) {
          setFormError("Quantity must be greater than zero.");
          return;
        }
        const prod = productsCatalog.find((p) => p.id === item.productId);
        const prodName = prod?.name || "Unknown Product";
        if (merged[item.productId]) {
          merged[item.productId].quantity += pQty;
          merged[item.productId].price = pPrice;
        } else {
          merged[item.productId] = {
            productId: item.productId,
            name: prodName,
            price: pPrice,
            quantity: pQty,
          };
        }
      }
      preparedProducts = Object.values(merged);
    } else {
      const parsedServicePrice = parseFloat(servicePrice);
      if (!servicePrice || isNaN(parsedServicePrice) || parsedServicePrice <= 0) {
        setFormError("Service price must be a positive number.");
        return;
      }

      if (paymentType === "Full") {
        const activeAccount = lookupAccounts.find((a) => a.id === activeAccountId);
        finalInstallments = [
          {
            id: "1",
            amount: total,
            status: "Paid",
            paidDate: date,
            accountId: activeAccountId,
            transactionMethod: activeAccount?.name || "",
          },
        ];
      } else {
        finalInstallments = installments;
      }

      for (const inst of finalInstallments) {
        if (inst.status === "Paid" && !inst.accountId) {
          setFormError("Select an account for all paid installments.");
          return;
        }
      }
    }

    let finalDiscountName = "";
    let finalDiscountAmount = 0;
    if (discountType === "Custom") {
      finalDiscountName = "Custom Discount";
      finalDiscountAmount = parseFloat(discountAmount) || 0;
    } else if (discountType !== "None") {
      const selected = discounts.find((d) => d.id === discountType);
      if (selected) {
        finalDiscountName = selected.name;
        finalDiscountAmount = selected.value;
      }
    }

    setSubmitting(true);
    try {
      const selectedAccount = lookupAccounts.find((a) => a.id === activeAccountId);
      const payload: SalePayload = {
        customerSocialName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerChannel,
        transactionName: transactionName.trim(),
        date,
        products: preparedProducts,
        subtotal,
        total,
        discountName: finalDiscountName,
        discountAmount: finalDiscountAmount,
        note: note.trim(),
        saleType,
      };

      if (saleType === "service") {
        payload.serviceType = serviceType;
        payload.serviceName = serviceName.trim() || serviceType;
        payload.paymentType = paymentType;
        payload.installmentPlan = installmentPlan;
        payload.installments = finalInstallments;
      }

      if (isEdit && sale) {
        payload.accountId = saleType === "service" ? "" : activeAccountId;
        payload.transactionMethod =
          saleType === "service" ? "" : selectedAccount?.name || "";
        payload.shared = enforceSharedVisibility(
          userRole,
          visibility === "Shared"
        );

        const oldSaleWithAccount: Sale = { ...sale };
        if (!oldSaleWithAccount.accountId) {
          const matched = lookupAccounts.find(
            (a) => a.name === oldSaleWithAccount.transactionMethod
          );
          if (matched) {
            oldSaleWithAccount.accountId = matched.id;
          }
        }
        await updateSaleTransaction(sale.id, payload, oldSaleWithAccount);
      } else {
        payload.shared = enforceSharedVisibility(
          userRole,
          visibility === "Shared"
        );
        payload.createdBy = userId;
        payload.createdAt = new Date().toISOString();
        await createSaleTransaction(payload, activeAccountId);
      }

      onOpenChange(false);
      await onSaved();
    } catch (err) {
      console.warn("Error saving sale transaction:", err);
      setFormError(
        getActionErrorMessage(
          err,
          isEdit
            ? "Failed to update sale transaction."
            : "Failed to save sale transaction."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const installmentSum = installments.reduce((sum, i) => sum + i.amount, 0);
  const installmentDiff = total - installmentSum;
  const remainingAmount = installments
    .filter((i) => i.status === "Pending")
    .reduce((sum, i) => sum + i.amount, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="sm:max-w-[580px] p-0 gap-0 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]"
      >
        <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
          <DialogTitle className="text-sm font-semibold">
            {isEdit ? "Edit Sale" : "New Sale"}
          </DialogTitle>
        </DialogHeader>

        <form
          id="sale-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4"
        >
          {formError && (
            <Alert variant="destructive" className="py-2">
              <AlertDescription className="text-xs">
                {formError}
              </AlertDescription>
            </Alert>
          )}

          <Tabs
            value={saleType}
            onValueChange={(val) => {
              const nextType = val as "product" | "service";
              setSaleType(nextType);
              if (nextType === "service" && paymentType === "Partial") {
                setInstallments((prev) =>
                  resyncPartialInstallments(
                    total,
                    installmentPlan,
                    customInstallmentCount,
                    prev
                  )
                );
              }
            }}
            className="w-full"
          >
            <TabsList className="grid grid-cols-2 w-full">
              <TabsTrigger value="product" className="text-xs">
                Product Sale
              </TabsTrigger>
              <TabsTrigger value="service" className="text-xs">
                Service Sale
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <RequiredLabel htmlFor="sale-customer">
                Customer Name
              </RequiredLabel>
              <Input
                id="sale-customer"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="John Doe"
              />
            </div>
            <div className="space-y-1.5">
              <RequiredLabel htmlFor="sale-email">Customer Email</RequiredLabel>
              <Input
                id="sale-email"
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="name@example.com"
              />
            </div>

            <div className="space-y-1.5">
              <RequiredLabel htmlFor="sale-tx-name" required>
                Transaction Name
              </RequiredLabel>
              <Input
                id="sale-tx-name"
                value={transactionName}
                onChange={(e) => setTransactionName(e.target.value)}
                placeholder="Order reference"
                required
              />
            </div>
            <div className="space-y-1.5">
              <RequiredLabel htmlFor="sale-date" required>
                Date
              </RequiredLabel>
              <Input
                id="sale-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="tabular-nums"
                required
              />
            </div>

            <div className="space-y-1.5">
              <RequiredLabel htmlFor="sale-channel" required>
                Channel
              </RequiredLabel>
              <Select
                value={customerChannel}
                onValueChange={setCustomerChannel}
              >
                <SelectTrigger id="sale-channel" className="w-full">
                  <SelectValue placeholder="Select channel" />
                </SelectTrigger>
                <SelectContent>
                  {CUSTOMER_CHANNELS.map((ch) => (
                    <SelectItem key={ch.value} value={ch.value}>
                      {ch.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {(saleType === "product" ||
              (saleType === "service" && paymentType === "Full")) && (
              <div className="space-y-1.5">
                <RequiredLabel htmlFor="sale-account" required>
                  Account
                </RequiredLabel>
                <Select
                  value={activeAccountId}
                  onValueChange={setTransactionMethod}
                >
                  <SelectTrigger id="sale-account" className="w-full">
                    <SelectValue
                      placeholder={
                        isEdit &&
                        activeAccountId &&
                        !accounts.some((a) => a.id === activeAccountId)
                          ? "Current account (restricted)"
                          : "Select account"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((acc) => (
                      <SelectItem key={acc.id} value={acc.id}>
                        {acc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {canChangeVisibility(userRole) && (
              <div className="space-y-1.5">
                <RequiredLabel htmlFor="sale-visibility" required>
                  Visibility
                </RequiredLabel>
                <Select
                  value={visibility}
                  onValueChange={(val) =>
                    setVisibility(val as "Shared" | "Only Me")
                  }
                >
                  <SelectTrigger id="sale-visibility" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Shared">Shared</SelectItem>
                    <SelectItem value="Only Me">Only Me</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="border-t border-border pt-4 space-y-3">
            {saleType === "product" ? (
              <>
                <div className="flex items-center justify-between">
                  <RequiredLabel required>Line Items</RequiredLabel>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() =>
                      setSaleItems((prev) => [
                        ...prev,
                        { productId: "", price: "", quantity: "1" },
                      ])
                    }
                    disabled={productsCatalog.length === 0}
                  >
                    <Plus className="h-3 w-3" />
                    Add item
                  </Button>
                </div>

                {productsCatalog.length === 0 ? (
                  <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                    No products available. Add a product first.
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="hidden sm:grid sm:grid-cols-[1fr_110px_68px_32px] gap-2 text-[11px] font-medium text-muted-foreground px-0.5">
                      <span>Product</span>
                      <span className="text-right">Price (Ks)</span>
                      <span className="text-right">Qty</span>
                      <span />
                    </div>
                    {saleItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-[1fr_110px_68px_32px] gap-2 items-center pb-2.5 sm:pb-0 border-b border-border sm:border-none last:border-none last:pb-0"
                      >
                        <Select
                          value={item.productId}
                          onValueChange={(val) => handleProductSelect(idx, val)}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Select product" />
                          </SelectTrigger>
                          <SelectContent>
                            {productsCatalog.map((prod) => (
                              <SelectItem key={prod.id} value={prod.id}>
                                {prod.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <div className="grid grid-cols-[1fr_76px_38px] sm:contents gap-2 items-end">
                          <div className="space-y-1 sm:space-y-0">
                            <span className="block sm:hidden text-[11px] font-medium text-muted-foreground">
                              Price (Ks)
                            </span>
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="0"
                              aria-label="Unit price"
                              value={item.price}
                              onChange={(e) =>
                                handleItemChange(idx, "price", e.target.value)
                              }
                              className="text-right tabular-nums"
                            />
                          </div>
                          <div className="space-y-1 sm:space-y-0">
                            <span className="block sm:hidden text-[11px] font-medium text-muted-foreground">
                              Qty
                            </span>
                            <Input
                              type="number"
                              min="1"
                              placeholder="1"
                              aria-label="Quantity"
                              value={item.quantity}
                              onChange={(e) =>
                                handleItemChange(idx, "quantity", e.target.value)
                              }
                              className="text-right tabular-nums"
                            />
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() =>
                              setSaleItems((prev) =>
                                prev.length === 1
                                  ? prev
                                  : prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 h-10 w-10 sm:h-8 sm:w-8"
                            disabled={saleItems.length === 1}
                            aria-label="Remove item"
                          >
                            <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-3">
                {servicesCatalog.length > 0 && (
                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="sale-svc-template">
                      Template
                    </RequiredLabel>
                    <Select onValueChange={handleTemplateSelect}>
                      <SelectTrigger id="sale-svc-template" className="w-full">
                        <SelectValue placeholder="Autofill from template" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="custom">Custom</SelectItem>
                        {servicesCatalog.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name} ({s.serviceType} · Ks{" "}
                            {s.basePrice.toLocaleString()})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="sale-svc-type" required>
                      Service Type
                    </RequiredLabel>
                    <Select
                      value={serviceType}
                      onValueChange={(val) => {
                        setServiceType(val);
                        setServiceName(val);
                      }}
                    >
                      <SelectTrigger id="sale-svc-type" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SERVICE_TYPES.map((t) => (
                          <SelectItem key={t} value={t}>
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="sale-svc-name" required>
                      Service Name
                    </RequiredLabel>
                    <Input
                      id="sale-svc-name"
                      value={serviceName}
                      onChange={(e) => setServiceName(e.target.value)}
                      placeholder="Advanced JS Mentorship"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="sale-svc-price" required>
                      Price (Ks)
                    </RequiredLabel>
                    <Input
                      id="sale-svc-price"
                      type="number"
                      min="1"
                      value={servicePrice}
                      onChange={(e) => handleServicePriceChange(e.target.value)}
                      placeholder="0"
                      className="text-right tabular-nums"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="sale-payment-term" required>
                      Payment Term
                    </RequiredLabel>
                    <Select
                      value={paymentType}
                      onValueChange={(val) =>
                        handlePaymentTypeChange(val as "Full" | "Partial")
                      }
                    >
                      <SelectTrigger id="sale-payment-term" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Full">Full Payment</SelectItem>
                        <SelectItem value="Partial">Partial Payment</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {paymentType === "Partial" && (
                  <div className="border-t border-border pt-3 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <RequiredLabel htmlFor="sale-inst-plan" required>
                          Installment Plan
                        </RequiredLabel>
                        <Select
                          value={installmentPlan}
                          onValueChange={(val) =>
                            handleInstallmentPlanChange(
                              val as "2" | "3" | "custom"
                            )
                          }
                        >
                          <SelectTrigger id="sale-inst-plan" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="2">2 payments (50/50)</SelectItem>
                            <SelectItem value="3">3 payments (equal)</SelectItem>
                            <SelectItem value="custom">Custom</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {installmentPlan === "custom" && (
                        <div className="space-y-1.5">
                          <RequiredLabel htmlFor="sale-inst-count" required>
                            Payments Count
                          </RequiredLabel>
                          <Input
                            id="sale-inst-count"
                            type="number"
                            min="2"
                            max="12"
                            value={customInstallmentCount}
                            onChange={(e) =>
                              handleCustomCountChange(e.target.value)
                            }
                            className="tabular-nums"
                            required
                          />
                        </div>
                      )}
                    </div>

                    <div className="divide-y divide-border border border-border rounded-md">
                      {installments.map((inst, idx) => (
                        <div key={inst.id} className="p-2.5 space-y-2">
                          <div className="grid grid-cols-[56px_1fr_110px] gap-2 items-center">
                            <span className="text-xs font-medium text-muted-foreground tabular-nums">
                              #{idx + 1}
                            </span>
                            <Input
                              type="number"
                              value={inst.amount}
                              onChange={(e) => {
                                const amt = parseFloat(e.target.value) || 0;
                                setInstallments((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, amount: amt } : row
                                  )
                                );
                              }}
                              className="text-right tabular-nums"
                              disabled={installmentPlan !== "custom"}
                            />
                            <Select
                              value={inst.status}
                              onValueChange={(val: "Paid" | "Pending") => {
                                const defaultAccId = accounts.some(
                                  (a) => a.id === activeAccountId
                                )
                                  ? activeAccountId
                                  : resolvedDefaultAccountId;
                                const activeAcc = lookupAccounts.find(
                                  (a) => a.id === defaultAccId
                                );
                                setInstallments((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? {
                                          ...row,
                                          status: val,
                                          paidDate:
                                            val === "Paid" ? date : undefined,
                                          accountId:
                                            val === "Paid"
                                              ? defaultAccId
                                              : undefined,
                                          transactionMethod:
                                            val === "Paid"
                                              ? activeAcc?.name || ""
                                              : undefined,
                                        }
                                      : row
                                  )
                                );
                              }}
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Paid">Paid</SelectItem>
                                <SelectItem value="Pending">Pending</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          {inst.status === "Paid" && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:pl-[64px]">
                              <Select
                                value={inst.accountId || ""}
                                onValueChange={(val) => {
                                  const activeAcc = accounts.find(
                                    (a) => a.id === val
                                  );
                                  setInstallments((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            accountId: val,
                                            transactionMethod:
                                              activeAcc?.name || "",
                                          }
                                        : row
                                    )
                                  );
                                }}
                              >
                                <SelectTrigger className="w-full">
                                  <SelectValue
                                    placeholder={
                                      inst.accountId &&
                                      !accounts.some(
                                        (a) => a.id === inst.accountId
                                      )
                                        ? "Current account (restricted)"
                                        : "Account"
                                    }
                                  />
                                </SelectTrigger>
                                <SelectContent>
                                  {accounts.map((a) => (
                                    <SelectItem key={a.id} value={a.id}>
                                      {a.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <Input
                                type="date"
                                value={inst.paidDate || date}
                                onChange={(e) => {
                                  const nextDate = e.target.value;
                                  setInstallments((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? { ...row, paidDate: nextDate }
                                        : row
                                    )
                                  );
                                }}
                                className="tabular-nums"
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {Math.abs(installmentDiff) > 0.01 && (
                      <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span className="tabular-nums">
                          Installments sum (Ks {installmentSum.toLocaleString()}
                          ) differs from total (Ks {total.toLocaleString()}) by
                          Ks {Math.abs(installmentDiff).toLocaleString()}.
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-border pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <RequiredLabel htmlFor="sale-discount-type">Discount</RequiredLabel>
              <Select
                value={discountType}
                onValueChange={handleDiscountTypeChange}
              >
                <SelectTrigger id="sale-discount-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="None">None</SelectItem>
                  <SelectItem value="Custom">Custom</SelectItem>
                  {discounts.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name} (Ks {d.value.toLocaleString()})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <RequiredLabel htmlFor="sale-discount-amt">
                Discount Amount (Ks)
              </RequiredLabel>
              <Input
                id="sale-discount-amt"
                type="number"
                min="0"
                value={discountAmount}
                onChange={(e) => handleDiscountAmountChange(e.target.value)}
                disabled={discountType !== "Custom"}
                placeholder="0"
                className="text-right tabular-nums"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <RequiredLabel htmlFor="sale-note">Note</RequiredLabel>
              <Input
                id="sale-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note"
              />
            </div>
          </div>

          <div className="border-t border-border pt-3 space-y-1 text-[13px]">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Subtotal</span>
              <span className="tabular-nums">
                Ks {subtotal.toLocaleString()}
              </span>
            </div>
            {activeDiscountVal > 0 && (
              <div className="flex justify-between text-xs text-destructive">
                <span>Discount</span>
                <span className="tabular-nums">
                  -Ks {activeDiscountVal.toLocaleString()}
                </span>
              </div>
            )}
            <div className="flex justify-between text-sm font-semibold pt-0.5">
              <span>Total</span>
              <span className="tabular-nums">Ks {total.toLocaleString()}</span>
            </div>
            {saleType === "service" && paymentType === "Partial" && (
              <div className="flex justify-between text-xs font-medium text-amber-700 dark:text-amber-400">
                <span>Remaining</span>
                <span className="tabular-nums">
                  Ks {remainingAmount.toLocaleString()}
                </span>
              </div>
            )}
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
            form="sale-form"
            size="sm"
            className="flex-1 sm:flex-none h-10 sm:h-7"
            disabled={
              submitting ||
              (saleType === "product" && productsCatalog.length === 0)
            }
          >
            {submitting
              ? "Saving..."
              : isEdit
                ? "Save Changes"
                : "Create Sale"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
