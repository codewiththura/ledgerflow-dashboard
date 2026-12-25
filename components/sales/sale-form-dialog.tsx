"use client";

import React, { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RequiredLabel } from "@/components/required-label";
import { CUSTOMER_CHANNELS, SERVICE_TYPES } from "@/components/sales/constants";
import { formatCurrency, getTodayIsoDate } from "@/lib/format";
import {
  calculateSaleTotals,
  getInitialDiscountSelection,
  getInstallmentSummary,
  prepareAndValidateProductItems,
  resolveDiscount,
  resolveSaleAccountId,
  syncInstallments,
  type SaleFormItem,
} from "@/lib/sales-utils";
import {
  createSaleTransaction,
  updateSaleTransaction,
} from "@/services/sales.service";
import type { Account } from "@/types/account";
import type {
  Discount,
  ProductCatalogItem,
  ServiceTemplate,
} from "@/types/catalog";
import type {
  Installment,
  InstallmentPlan,
  PaymentType,
  Sale,
  SaleInput,
  SaleType,
  VisibilityOption,
} from "@/types/transaction";

interface SaleFormDialogProps {
  mode: "create" | "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sale?: Sale | null;
  accounts: Pick<Account, "id" | "name">[];
  productsCatalog: ProductCatalogItem[];
  predefinedDiscounts: Discount[];
  servicesCatalog: ServiceTemplate[];
  isAdmin: boolean;
  userId: string;
  onSaved: () => Promise<void>;
}

const EMPTY_PRODUCT_ROW: SaleFormItem = {
  productId: "",
  price: "",
  quantity: "1",
};

function SaleFormBody({
  mode,
  sale,
  accounts,
  productsCatalog,
  predefinedDiscounts,
  servicesCatalog,
  isAdmin,
  userId,
  onClose,
  onSaved,
}: Omit<SaleFormDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
}) {
  const isEdit = mode === "edit" && Boolean(sale);

  const initialDiscount = useMemo(
    () =>
      isEdit && sale
        ? getInitialDiscountSelection(sale, predefinedDiscounts)
        : { discountType: "None", discountAmount: "0" },
    [isEdit, sale, predefinedDiscounts]
  );

  const [saleType, setSaleType] = useState<SaleType>(
    isEdit && sale?.saleType ? sale.saleType : "product"
  );
  const [customerName, setCustomerName] = useState(
    isEdit && sale ? sale.customerSocialName : ""
  );
  const [customerEmail, setCustomerEmail] = useState(
    isEdit && sale ? sale.customerEmail : ""
  );
  const [customerChannel, setCustomerChannel] = useState(
    isEdit && sale?.customerChannel ? sale.customerChannel : "facebook"
  );
  const [transactionName, setTransactionName] = useState(
    isEdit && sale ? sale.transactionName : ""
  );
  const [transactionMethod, setTransactionMethod] = useState<string>(() => {
    if (isEdit && sale) {
      return resolveSaleAccountId(sale, accounts);
    }
    return "";
  });
  const effectiveTransactionMethod =
    transactionMethod || (!isEdit ? accounts[0]?.id || "" : "");
  const [date, setDate] = useState(
    isEdit && sale ? sale.date : getTodayIsoDate()
  );
  const [visibility, setVisibility] = useState<VisibilityOption>(
    isEdit && sale ? (sale.shared ? "Shared" : "Only Me") : "Only Me"
  );
  const [discountType, setDiscountType] = useState(initialDiscount.discountType);
  const [discountAmount, setDiscountAmount] = useState(
    initialDiscount.discountAmount
  );
  const [note, setNote] = useState(isEdit && sale?.note ? sale.note : "");

  // Product items
  const [saleItems, setSaleItems] = useState<SaleFormItem[]>(() => {
    if (isEdit && sale?.products && sale.products.length > 0) {
      return sale.products.map((p) => ({
        productId: p.productId,
        price: p.price.toString(),
        quantity: p.quantity.toString(),
      }));
    }
    return [{ ...EMPTY_PRODUCT_ROW }];
  });

  // Service fields
  const [serviceType, setServiceType] = useState(
    isEdit && sale?.serviceType ? sale.serviceType : "Mentorship"
  );
  const [serviceName, setServiceName] = useState(
    isEdit && sale?.serviceName ? sale.serviceName : ""
  );
  const [servicePrice, setServicePrice] = useState(() => {
    if (isEdit && sale?.saleType === "service") {
      return (sale.subtotal || sale.total || 0).toString();
    }
    return "";
  });
  const [paymentType, setPaymentType] = useState<PaymentType>(
    isEdit && sale?.paymentType ? sale.paymentType : "Full"
  );
  const [installmentPlan, setInstallmentPlan] = useState<InstallmentPlan>(
    isEdit && sale?.installmentPlan ? sale.installmentPlan : "2"
  );
  const [customInstallmentCount, setCustomInstallmentCount] = useState(() => {
    if (
      isEdit &&
      sale?.saleType === "service" &&
      sale.installmentPlan === "custom" &&
      sale.installments
    ) {
      return sale.installments.length.toString();
    }
    return "4";
  });
  const [installments, setInstallments] = useState<Installment[]>(
    isEdit && sale?.saleType === "service" && sale.installments
      ? sale.installments
      : []
  );

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const totals = useMemo(
    () =>
      calculateSaleTotals({
        saleType,
        servicePrice,
        saleItems,
        discountType,
        discountAmount,
        predefinedDiscounts,
      }),
    [
      saleType,
      servicePrice,
      saleItems,
      discountType,
      discountAmount,
      predefinedDiscounts,
    ]
  );

  // Derive installments synchronously from form state — avoids cascading effect renders
  const effectiveInstallments = useMemo<Installment[]>(() => {
    if (saleType !== "service") return installments;

    const sPrice = parseFloat(servicePrice) || 0;
    const { discountVal } = resolveDiscount(
      discountType,
      discountAmount,
      predefinedDiscounts
    );
    const total = Math.max(0, sPrice - discountVal);

    if (paymentType === "Full") {
      const activeAccount = accounts.find(
        (a) => a.id === effectiveTransactionMethod
      );
      return [
        {
          id: "1",
          amount: total,
          status: "Paid",
          paidDate: date,
          accountId: effectiveTransactionMethod,
          transactionMethod: activeAccount?.name || "",
        },
      ];
    }

    const cleanPrev =
      installments.length === 1 && installments[0].id === "1"
        ? []
        : installments;
    return syncInstallments(
      total,
      installmentPlan,
      customInstallmentCount,
      cleanPrev
    );
  }, [
    saleType,
    servicePrice,
    discountType,
    discountAmount,
    paymentType,
    installmentPlan,
    customInstallmentCount,
    effectiveTransactionMethod,
    date,
    accounts,
    predefinedDiscounts,
    installments,
  ]);

  const installmentSummary = useMemo(
    () => getInstallmentSummary(effectiveInstallments),
    [effectiveInstallments]
  );

  const installmentDiscrepancy = totals.total - installmentSummary.totalAmount;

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
      return;
    }

    const next = [...saleItems];
    next[index] = {
      ...next[index],
      productId,
      price: selectedProd.price.toString(),
    };
    setSaleItems(next);
  };

  const handleItemChange = (
    index: number,
    key: "price" | "quantity",
    value: string
  ) => {
    const next = [...saleItems];
    next[index] = { ...next[index], [key]: value };
    setSaleItems(next);
  };

  const handleAddItemRow = () => {
    setSaleItems((prev) => [...prev, { ...EMPTY_PRODUCT_ROW }]);
  };

  const handleRemoveItemRow = (index: number) => {
    if (saleItems.length === 1) return;
    setSaleItems((prev) => prev.filter((_, i) => i !== index));
  };

  const updateInstallment = (
    index: number,
    patch: Partial<Installment>
  ): void => {
    const next = [...effectiveInstallments];
    next[index] = { ...next[index], ...patch };
    setInstallments(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!transactionName.trim()) {
      setFormError("Transaction name/description is required.");
      return;
    }
    if (!date) {
      setFormError("Date is required.");
      return;
    }

    let preparedProducts: Sale["products"] = [];
    if (saleType === "product") {
      const validated = prepareAndValidateProductItems(
        saleItems,
        productsCatalog
      );
      if (validated.error) {
        setFormError(validated.error);
        return;
      }
      preparedProducts = validated.items;
    } else {
      const parsedPrice = parseFloat(servicePrice);
      if (!servicePrice || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        setFormError("Service price must be a valid positive number.");
        return;
      }
      for (const inst of effectiveInstallments) {
        if (inst.status === "Paid" && !inst.accountId) {
          setFormError("Please select an account for all paid installments.");
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const { subtotal, total, discountName, discountVal } = totals;
      const selectedAccount = accounts.find(
        (a) => a.id === effectiveTransactionMethod
      );

      if (isEdit && sale) {
        const oldSaleWithAccount: Sale = {
          ...sale,
          accountId: resolveSaleAccountId(sale, accounts),
        };

        const updatedFields: Partial<Sale> = {
          customerSocialName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerChannel,
          transactionName: transactionName.trim(),
          accountId: saleType === "service" ? "" : effectiveTransactionMethod,
          transactionMethod:
            saleType === "service" ? "" : selectedAccount?.name || "",
          date,
          products: preparedProducts,
          subtotal,
          total,
          discountName,
          discountAmount: discountVal,
          note: note.trim(),
          saleType,
        };

        if (saleType === "service") {
          updatedFields.serviceType = serviceType;
          updatedFields.serviceName = serviceName.trim() || serviceType;
          updatedFields.paymentType = paymentType;
          updatedFields.installmentPlan = installmentPlan;
          updatedFields.installments = effectiveInstallments;
        }

        if (isAdmin) {
          updatedFields.shared = visibility === "Shared";
        }

        await updateSaleTransaction(sale.id, updatedFields, oldSaleWithAccount);
      } else {
        const isShared = isAdmin ? visibility === "Shared" : true;
        const saleData: Omit<SaleInput, "transactionMethod"> = {
          customerSocialName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerChannel,
          transactionName: transactionName.trim(),
          date,
          products: preparedProducts,
          subtotal,
          total,
          shared: isShared,
          createdBy: userId,
          createdAt: new Date().toISOString(),
          discountName,
          discountAmount: discountVal,
          note: note.trim(),
          saleType,
        };

        if (saleType === "service") {
          saleData.serviceType = serviceType;
          saleData.serviceName = serviceName.trim() || serviceType;
          saleData.paymentType = paymentType;
          saleData.installmentPlan = installmentPlan;
          saleData.installments = effectiveInstallments;
        }

        await createSaleTransaction(saleData, effectiveTransactionMethod);
      }

      onClose();
      await onSaved();
    } catch (err) {
      console.error(
        isEdit ? "Error updating sale record:" : "Error creating sale record:",
        err
      );
      setFormError(
        isEdit
          ? "Failed to update sale transaction."
          : "Failed to save sale transaction."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const idPrefix = isEdit ? "edit-" : "";

  return (
    <form onSubmit={handleSubmit} className="space-y-4 py-4">
      {formError && (
        <Alert variant="destructive">
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      {/* Sale Type Selector */}
      <div className="space-y-2">
        <RequiredLabel>Sale Type</RequiredLabel>
        <Tabs
          value={saleType}
          onValueChange={(val) => setSaleType(val as SaleType)}
          className="w-full"
        >
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="product">Product Sale</TabsTrigger>
            <TabsTrigger value="service">Service Sale</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Customer info */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <RequiredLabel htmlFor={`${idPrefix}customerName`}>
            Customer Social Name
          </RequiredLabel>
          <Input
            id={`${idPrefix}customerName`}
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="E.g. John Doe Facebook"
          />
        </div>
        <div className="space-y-2">
          <RequiredLabel htmlFor={`${idPrefix}customerEmail`}>
            Customer Email
          </RequiredLabel>
          <Input
            id={`${idPrefix}customerEmail`}
            type="email"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            placeholder="john.doe@example.com"
          />
        </div>
      </div>

      {/* Transaction info */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <RequiredLabel htmlFor={`${idPrefix}transactionName`} required>
            Transaction Name
          </RequiredLabel>
          <Input
            id={`${idPrefix}transactionName`}
            value={transactionName}
            onChange={(e) => setTransactionName(e.target.value)}
            placeholder="E.g. John Doe 26/05/2026"
            required
          />
        </div>
        <div className="space-y-2">
          <RequiredLabel htmlFor={`${idPrefix}date`} required>
            Date
          </RequiredLabel>
          <Input
            id={`${idPrefix}date`}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>
      </div>

      {/* Channel & Payment Method */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <RequiredLabel htmlFor={`${idPrefix}customerChannel`} required>
            Source Channel
          </RequiredLabel>
          <Select value={customerChannel} onValueChange={setCustomerChannel}>
            <SelectTrigger id={`${idPrefix}customerChannel`}>
              <SelectValue placeholder="Select Source Channel" />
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
          <div className="space-y-2">
            <RequiredLabel htmlFor={`${idPrefix}method`} required>
              Transaction Method (Account)
            </RequiredLabel>
            <Select
              value={effectiveTransactionMethod}
              onValueChange={setTransactionMethod}
            >
              <SelectTrigger id={`${idPrefix}method`}>
                <SelectValue placeholder="Select Account" />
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
      </div>

      {isAdmin && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <RequiredLabel htmlFor={`${idPrefix}visibility`} required>
              Visibility
            </RequiredLabel>
            <Select
              value={visibility}
              onValueChange={(val) => setVisibility(val as VisibilityOption)}
            >
              <SelectTrigger id={`${idPrefix}visibility`}>
                <SelectValue placeholder="Select visibility" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Shared">Shared</SelectItem>
                <SelectItem value="Only Me">Only Me</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Discounts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-border pt-4">
        <div className="space-y-2">
          <RequiredLabel htmlFor={`${idPrefix}discountType`}>
            Discount Type
          </RequiredLabel>
          <Select
            value={discountType}
            onValueChange={(val) => {
              setDiscountType(val);
              if (val === "None") {
                setDiscountAmount("0");
              } else if (val !== "Custom") {
                const selected = predefinedDiscounts.find((d) => d.id === val);
                if (selected) {
                  setDiscountAmount(selected.value.toString());
                }
              }
            }}
          >
            <SelectTrigger id={`${idPrefix}discountType`}>
              <SelectValue placeholder="No Discount" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="None">No Discount</SelectItem>
              <SelectItem value="Custom">Custom Discount</SelectItem>
              {predefinedDiscounts.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name} ({formatCurrency(d.value)})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <RequiredLabel htmlFor={`${idPrefix}discountAmount`}>
            Discount Amount (Ks)
          </RequiredLabel>
          <Input
            id={`${idPrefix}discountAmount`}
            type="number"
            min="0"
            value={discountAmount}
            onChange={(e) => setDiscountAmount(e.target.value)}
            disabled={discountType !== "Custom"}
            placeholder="0"
          />
        </div>
      </div>

      <div className="space-y-2">
        <RequiredLabel htmlFor={`${idPrefix}note`}>
          Note (Optional)
        </RequiredLabel>
        <Input
          id={`${idPrefix}note`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="E.g. Special request or customer contact details"
        />
      </div>

      {/* Product vs Service Section */}
      {saleType === "product" ? (
        <div className="space-y-4 border-t border-border pt-4">
          <div className="flex justify-between items-center">
            <RequiredLabel required>Products Sold</RequiredLabel>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddItemRow}
              className="text-xs h-7 px-2"
              disabled={productsCatalog.length === 0}
            >
              <Plus className="h-3 w-3 mr-1" /> Add Product
            </Button>
          </div>

          {productsCatalog.length === 0 ? (
            <div className="text-xs text-yellow-600 bg-yellow-50 p-2 rounded border border-yellow-200">
              No approved products exist. Please add products and approve them
              first.
            </div>
          ) : (
            <div className="space-y-3">
              {saleItems.map((item, idx) => (
                <div
                  key={idx}
                  className="flex flex-col sm:flex-row gap-2 items-start sm:items-end border-b border-border pb-3 sm:border-none sm:pb-0"
                >
                  <div className="flex-1 w-full space-y-1 sm:space-y-0">
                    <RequiredLabel className="sm:hidden text-xs text-muted-foreground">
                      Product
                    </RequiredLabel>
                    <Select
                      value={item.productId}
                      onValueChange={(val) => handleProductSelect(idx, val)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select Product" />
                      </SelectTrigger>
                      <SelectContent>
                        {productsCatalog.map((prod) => (
                          <SelectItem key={prod.id} value={prod.id}>
                            {prod.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="w-full sm:w-40 flex flex-row gap-2">
                    <div className="space-y-1 sm:space-y-0">
                      <RequiredLabel className="sm:hidden text-xs text-muted-foreground">
                        Price
                      </RequiredLabel>
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        value={item.price}
                        onChange={(e) =>
                          handleItemChange(idx, "price", e.target.value)
                        }
                        className="w-full text-right"
                      />
                    </div>
                    <div className="space-y-1 sm:space-y-0">
                      <RequiredLabel className="sm:hidden text-xs text-muted-foreground">
                        Qty
                      </RequiredLabel>
                      <Input
                        type="number"
                        min="1"
                        placeholder="1"
                        value={item.quantity}
                        onChange={(e) =>
                          handleItemChange(idx, "quantity", e.target.value)
                        }
                        className="w-full sm:w-14 text-right"
                      />
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handleRemoveItemRow(idx)}
                    className="text-destructive h-9 w-9 self-end"
                    disabled={saleItems.length === 1}
                    aria-label="Remove product row"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 border-t border-border pt-4">
          {servicesCatalog.length > 0 && (
            <div className="space-y-2">
              <RequiredLabel htmlFor={`${idPrefix}selectTemplate`}>
                Saved Service Template (Optional)
              </RequiredLabel>
              <Select
                onValueChange={(val) => {
                  if (val !== "custom") {
                    const selected = servicesCatalog.find((s) => s.id === val);
                    if (selected) {
                      setServiceType(selected.serviceType);
                      setServiceName(selected.name);
                      setServicePrice(selected.basePrice.toString());
                    }
                  }
                }}
              >
                <SelectTrigger id={`${idPrefix}selectTemplate`}>
                  <SelectValue placeholder="Select a saved service template to autofill" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="custom">
                    Custom (Create from scratch)
                  </SelectItem>
                  {servicesCatalog.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name} ({s.serviceType} - {formatCurrency(s.basePrice)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <RequiredLabel htmlFor={`${idPrefix}serviceType`} required>
                Service Type
              </RequiredLabel>
              <Select
                value={serviceType}
                onValueChange={(val) => {
                  setServiceType(val);
                  setServiceName(val);
                }}
              >
                <SelectTrigger id={`${idPrefix}serviceType`}>
                  <SelectValue placeholder="Select Service Type" />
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
            <div className="space-y-2">
              <RequiredLabel htmlFor={`${idPrefix}serviceName`} required>
                {isEdit ? "Service Custom Name" : "Service Name"}
              </RequiredLabel>
              <Input
                id={`${idPrefix}serviceName`}
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                placeholder="E.g. Advanced JS Mentorship"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <RequiredLabel htmlFor={`${idPrefix}servicePrice`} required>
                Price (Ks)
              </RequiredLabel>
              <Input
                id={`${idPrefix}servicePrice`}
                type="number"
                min="1"
                value={servicePrice}
                onChange={(e) => setServicePrice(e.target.value)}
                placeholder="300000"
                required
              />
            </div>
            <div className="space-y-2">
              <RequiredLabel htmlFor={`${idPrefix}paymentType`} required>
                Payment Term
              </RequiredLabel>
              <Select
                value={paymentType}
                onValueChange={(val) => setPaymentType(val as PaymentType)}
              >
                <SelectTrigger id={`${idPrefix}paymentType`}>
                  <SelectValue placeholder="Select Payment Term" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Full">Full Payment</SelectItem>
                  <SelectItem value="Partial">Partial Payment</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {paymentType === "Partial" && (
            <div className="space-y-4 border-t border-border/60 pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <RequiredLabel
                    htmlFor={`${idPrefix}installmentPlan`}
                    required
                  >
                    Installment Plan
                  </RequiredLabel>
                  <Select
                    value={installmentPlan}
                    onValueChange={(val) =>
                      setInstallmentPlan(val as InstallmentPlan)
                    }
                  >
                    <SelectTrigger id={`${idPrefix}installmentPlan`}>
                      <SelectValue placeholder="Select Plan" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="2">
                        2 times paid (50% / 50%)
                      </SelectItem>
                      <SelectItem value="3">
                        3 times paid (33.3% / 33.3% / 33.3%)
                      </SelectItem>
                      <SelectItem value="custom">Custom Plan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {installmentPlan === "custom" && (
                  <div className="space-y-2">
                    <RequiredLabel
                      htmlFor={`${idPrefix}customInstallmentCount`}
                      required
                    >
                      Number of Payments
                    </RequiredLabel>
                    <Input
                      id={`${idPrefix}customInstallmentCount`}
                      type="number"
                      min="2"
                      max="12"
                      value={customInstallmentCount}
                      onChange={(e) =>
                        setCustomInstallmentCount(e.target.value)
                      }
                      required
                    />
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <span className="font-bold text-xs text-muted-foreground uppercase tracking-wider block">
                  Payments Schedule
                </span>
                {effectiveInstallments.map((inst, idx) => (
                  <div
                    key={inst.id}
                    className="border-b border-border pb-3 space-y-2 last:border-b-0 last:pb-0"
                  >
                    <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                      <div className="w-full sm:w-28 text-xs font-semibold text-muted-foreground">
                        Payment #{idx + 1}
                      </div>
                      <div className="flex-1 w-full">
                        <RequiredLabel className="sm:hidden text-xs text-muted-foreground">
                          Amount (Ks)
                        </RequiredLabel>
                        <Input
                          type="number"
                          value={inst.amount}
                          onChange={(e) =>
                            updateInstallment(idx, {
                              amount: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-full text-right animate-none"
                          disabled={installmentPlan !== "custom"}
                        />
                      </div>
                      <div className="w-full sm:w-40">
                        <RequiredLabel className="sm:hidden text-xs text-muted-foreground">
                          Status
                        </RequiredLabel>
                        <Select
                          value={inst.status}
                          onValueChange={(val) => {
                            const status = val as "Paid" | "Pending";
                            const activeAccount = accounts.find(
                              (a) => a.id === effectiveTransactionMethod
                            );
                            updateInstallment(idx, {
                              status,
                              paidDate: status === "Paid" ? date : undefined,
                              accountId:
                                status === "Paid"
                                  ? effectiveTransactionMethod
                                  : undefined,
                              transactionMethod:
                                status === "Paid"
                                  ? activeAccount?.name || ""
                                  : undefined,
                            });
                          }}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Paid">Paid</SelectItem>
                            <SelectItem value="Pending">Pending</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {inst.status === "Paid" && (
                      <div className="flex flex-col sm:flex-row gap-2 sm:pl-30">
                        <div className="flex-1 w-full">
                          <RequiredLabel className="sm:hidden text-xs text-muted-foreground">
                            Account
                          </RequiredLabel>
                          <Select
                            value={inst.accountId || ""}
                            onValueChange={(val) => {
                              const activeAccount = accounts.find(
                                (a) => a.id === val
                              );
                              updateInstallment(idx, {
                                accountId: val,
                                transactionMethod: activeAccount?.name || "",
                              });
                            }}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Account" />
                            </SelectTrigger>
                            <SelectContent>
                              {accounts.map((a) => (
                                <SelectItem key={a.id} value={a.id}>
                                  {a.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="w-full sm:w-40">
                          <RequiredLabel className="sm:hidden text-xs text-muted-foreground">
                            Paid Date
                          </RequiredLabel>
                          <Input
                            type="date"
                            value={inst.paidDate || date}
                            onChange={(e) =>
                              updateInstallment(idx, {
                                paidDate: e.target.value,
                              })
                            }
                            className="w-full"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {Math.abs(installmentDiscrepancy) > 0.01 && (
                  <div className="p-2.5 rounded border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-950/30 dark:bg-amber-950/20 dark:text-amber-400 text-xs flex flex-col gap-1">
                    <span className="font-semibold">
                      Payment Schedule Discrepancy
                    </span>
                    <span>
                      The installments total (
                      {formatCurrency(installmentSummary.totalAmount)}) is{" "}
                      {installmentDiscrepancy > 0 ? (
                        <span className="font-bold text-amber-900 dark:text-amber-300">
                          {formatCurrency(installmentDiscrepancy)} less
                        </span>
                      ) : (
                        <span className="font-bold text-amber-900 dark:text-amber-300">
                          {formatCurrency(Math.abs(installmentDiscrepancy))} in
                          excess
                        </span>
                      )}{" "}
                      than the total sale amount ({formatCurrency(totals.total)}
                      ).
                    </span>
                    <span className="text-[10px] text-muted-foreground mt-0.5">
                      You can still save this sale record with this discrepancy.
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Totals Summary */}
      <div className="flex flex-col items-end border-t border-border pt-4 text-sm font-sans space-y-1">
        <div className="flex gap-4">
          <span className="text-muted-foreground">Subtotal:</span>
          <span className="font-bold">{formatCurrency(totals.subtotal)}</span>
        </div>
        {totals.discountVal > 0 && (
          <div className="flex gap-4 text-red-600 text-xs">
            <span>Discount:</span>
            <span>-{formatCurrency(totals.discountVal)}</span>
          </div>
        )}
        <div className="flex gap-4 text-base font-bold">
          <span className="text-foreground">Total:</span>
          <span className="text-primary">{formatCurrency(totals.total)}</span>
        </div>
        {saleType === "service" && paymentType === "Partial" && (
          <div className="flex gap-4 text-base font-bold text-amber-600">
            <span>Remaining Amount:</span>
            <span>{formatCurrency(installmentSummary.pendingAmount)}</span>
          </div>
        )}
      </div>

      <DialogFooter className="pt-4 gap-2">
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
          disabled={
            submitting ||
            (saleType === "product" && productsCatalog.length === 0)
          }
        >
          {submitting ? "Saving..." : isEdit ? "Save Changes" : "Save Sale"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function SaleFormDialog(props: SaleFormDialogProps) {
  const { mode, open, onOpenChange, sale } = props;
  const isEdit = mode === "edit";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-[550px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit Sale Record" : "Add New Sale"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update the details of this sale."
              : "Create a new customer sale record."}
          </DialogDescription>
        </DialogHeader>
        {open && (!isEdit || sale) && (
          <SaleFormBody
            key={`${mode}-${sale?.id ?? "new"}`}
            {...props}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
