"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getActionErrorMessage } from "@/lib/firestore-error";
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
import { Check, Pencil } from "lucide-react";
import { updateSaleTransaction } from "@/lib/accounts-db";
import { useSettings } from "@/context/settings-context";
import type { AccountOption, ProductItem, Sale } from "./types";

interface SaleDetailsDialogProps {
  sale: Sale | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: AccountOption[];
  allAccounts?: AccountOption[];
  defaultAccountId?: string;
  onSaleUpdated: (updated: Sale) => void;
  onEdit: (sale: Sale) => void;
  onRefresh: () => Promise<void>;
}

export function SaleDetailsDialog({
  sale,
  open,
  onOpenChange,
  accounts,
  allAccounts,
  defaultAccountId,
  onSaleUpdated,
  onEdit,
  onRefresh,
}: SaleDetailsDialogProps) {
  const { formatDate } = useSettings();
  const lookupAccounts = allAccounts ?? accounts;
  const preferredAccountId =
    defaultAccountId && accounts.some((a) => a.id === defaultAccountId)
      ? defaultAccountId
      : accounts[0]?.id || "";
  const [payingInstallmentId, setPayingInstallmentId] = useState<string | null>(
    null
  );
  const [payingAccountId, setPayingAccountId] = useState("");
  const [payingDate, setPayingDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setPayingInstallmentId(null);
      setPaymentError(null);
    }
    onOpenChange(next);
  };

  const handleMarkPaid = async (instId: string) => {
    if (!sale || !payingAccountId) return;
    setPaymentError(null);
    setSavingPayment(true);
    try {
      const selectedAcc = lookupAccounts.find((a) => a.id === payingAccountId);
      const updatedInstallments =
        sale.installments?.map((inst) =>
          inst.id === instId
            ? {
                ...inst,
                status: "Paid" as const,
                paidDate: payingDate,
                accountId: payingAccountId,
                transactionMethod: selectedAcc?.name || "",
              }
            : inst
        ) || [];

      const updatedSale: Sale = {
        ...sale,
        installments: updatedInstallments,
      };

      const oldSaleWithAccount: Sale = { ...sale };
      if (!oldSaleWithAccount.accountId) {
        const matchedAcc = lookupAccounts.find(
          (a) =>
            a.name === oldSaleWithAccount.transactionMethod ||
            a.id === oldSaleWithAccount.accountId
        );
        if (matchedAcc) {
          oldSaleWithAccount.accountId = matchedAcc.id;
        }
      }

      await updateSaleTransaction(sale.id, updatedSale, oldSaleWithAccount);
      onSaleUpdated(updatedSale);
      setPayingInstallmentId(null);
      await onRefresh();
    } catch (err) {
      console.warn("Error marking installment as paid:", err);
      setPaymentError(
        getActionErrorMessage(err, "Failed to mark installment as paid.")
      );
    } finally {
      setSavingPayment(false);
    }
  };

  const mergedProducts = React.useMemo(() => {
    if (!sale || sale.saleType === "service") return [];
    const merged: ProductItem[] = [];
    for (const p of sale.products || []) {
      const existing = merged.find((item) => item.productId === p.productId);
      if (existing) {
        existing.quantity += p.quantity;
      } else {
        merged.push({ ...p });
      }
    }
    return merged;
  }, [sale]);

  const remainingAmount =
    sale?.saleType === "service" && sale.installments
      ? sale.installments
          .filter((inst) => inst.status === "Pending")
          .reduce((sum, inst) => sum + inst.amount, 0)
      : 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="sm:max-w-[480px] p-0 gap-0 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]"
      >
        <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
          <DialogTitle className="text-sm font-semibold">
            Sale Details
          </DialogTitle>
        </DialogHeader>

        {sale && (
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4 text-[13px]">
            {paymentError && (
              <Alert variant="destructive" className="py-2">
                <AlertDescription className="text-xs">
                  {paymentError}
                </AlertDescription>
              </Alert>
            )}
            <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-2 pb-4 border-b border-border">
              <dt className="text-muted-foreground">Date</dt>
              <dd className="text-right tabular-nums">{formatDate(sale.date)}</dd>

              <dt className="text-muted-foreground">Customer</dt>
              <dd className="text-right font-medium">
                {sale.customerSocialName || "—"}
              </dd>

              <dt className="text-muted-foreground">Email</dt>
              <dd className="text-right break-all">
                {sale.customerEmail || "—"}
              </dd>

              {sale.customerChannel && (
                <>
                  <dt className="text-muted-foreground">Channel</dt>
                  <dd className="text-right capitalize">
                    {sale.customerChannel}
                  </dd>
                </>
              )}

              <dt className="text-muted-foreground">Transaction</dt>
              <dd className="text-right font-medium">{sale.transactionName}</dd>

              <dt className="text-muted-foreground">Account</dt>
              <dd className="text-right">{sale.transactionMethod || "—"}</dd>
            </dl>

            {sale.saleType === "service" ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium">{sale.serviceName || "—"}</div>
                    <div className="text-xs text-muted-foreground">
                      {sale.serviceType}
                    </div>
                  </div>
                  <Badge
                    variant="secondary"
                    className="rounded-md text-[11px] font-medium"
                  >
                    Service
                  </Badge>
                </div>

                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-2">
                    Installments
                  </div>
                  <div className="divide-y divide-border border border-border rounded-md">
                    {sale.installments?.map((inst, idx) => (
                      <div key={inst.id} className="px-3 py-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-xs text-muted-foreground tabular-nums w-6">
                              #{idx + 1}
                            </span>
                            <span className="font-medium tabular-nums">
                              Ks {inst.amount.toLocaleString()}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {inst.status === "Paid" ? (
                              <Badge
                                variant="outline"
                                className="rounded-md text-[11px] font-medium border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              >
                                Paid
                              </Badge>
                            ) : (
                              <>
                                <Badge
                                  variant="outline"
                                  className="rounded-md text-[11px] font-medium border-border bg-muted text-muted-foreground"
                                >
                                  Pending
                                </Badge>
                                {payingInstallmentId !== inst.id && (
                                  <Button
                                    type="button"
                                    size="xs"
                                    variant="outline"
                                    onClick={() => {
                                      setPayingInstallmentId(inst.id);
                                      setPayingAccountId(preferredAccountId);
                                      setPayingDate(
                                        new Date().toISOString().split("T")[0]
                                      );
                                    }}
                                  >
                                    Mark paid
                                  </Button>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {inst.status === "Paid" && inst.transactionMethod && (
                          <div className="flex items-center justify-between text-xs text-muted-foreground pl-8.5">
                            <span>{inst.transactionMethod}</span>
                            <span className="tabular-nums">
                              {formatDate(inst.paidDate)}
                            </span>
                          </div>
                        )}

                        {inst.status === "Pending" &&
                          payingInstallmentId === inst.id && (
                            <div className="pt-2 border-t border-border space-y-2">
                              <div className="grid grid-cols-2 gap-2">
                                <Select
                                  value={payingAccountId}
                                  onValueChange={setPayingAccountId}
                                >
                                  <SelectTrigger
                                    size="sm"
                                    className="w-full text-xs"
                                  >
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
                                <Input
                                  type="date"
                                  value={payingDate}
                                  onChange={(e) => setPayingDate(e.target.value)}
                                  className="h-7 text-xs tabular-nums"
                                />
                              </div>
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="ghost"
                                  onClick={() => setPayingInstallmentId(null)}
                                  disabled={savingPayment}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  type="button"
                                  size="xs"
                                  onClick={() => handleMarkPaid(inst.id)}
                                  disabled={!payingAccountId || savingPayment}
                                >
                                  <Check className="h-3 w-3" />
                                  {savingPayment ? "Saving..." : "Confirm"}
                                </Button>
                              </div>
                            </div>
                          )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <div className="text-xs font-medium text-muted-foreground mb-2">
                  Products
                </div>
                <div className="divide-y divide-border border border-border rounded-md">
                  {mergedProducts.map((p, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3 py-2 gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">{p.name}</div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {p.quantity} × Ks {p.price.toLocaleString()}
                        </div>
                      </div>
                      <span className="font-medium tabular-nums shrink-0">
                        Ks {(p.price * p.quantity).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-border pt-3 space-y-1.5">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  Ks {sale.subtotal.toLocaleString()}
                </span>
              </div>
              {sale.discountAmount ? (
                <div className="flex justify-between text-xs text-destructive">
                  <span>
                    Discount{sale.discountName ? ` (${sale.discountName})` : ""}
                  </span>
                  <span className="tabular-nums">
                    -Ks {sale.discountAmount.toLocaleString()}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between text-sm font-semibold pt-1">
                <span>Total</span>
                <span className="tabular-nums">
                  Ks {sale.total.toLocaleString()}
                </span>
              </div>
              {sale.saleType === "service" &&
                sale.paymentType === "Partial" && (
                  <div className="flex justify-between text-xs font-medium text-amber-700 dark:text-amber-400">
                    <span>Remaining</span>
                    <span className="tabular-nums">
                      Ks {remainingAmount.toLocaleString()}
                    </span>
                  </div>
                )}
            </div>

            {sale.note && (
              <div className="border-t border-border pt-3 text-xs text-muted-foreground">
                <span className="font-medium text-foreground mr-1">Note:</span>
                {sale.note}
              </div>
            )}
          </div>
        )}

        <DialogFooter className="shrink-0 mx-0 mb-0 rounded-none border-t border-border bg-muted/30 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 flex-row justify-between sm:justify-between gap-2">
          {sale ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1 sm:flex-none h-10 sm:h-7"
              onClick={() => {
                onOpenChange(false);
                onEdit(sale);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
          ) : (
            <div />
          )}
          <Button
            size="sm"
            className="flex-1 sm:flex-none h-10 sm:h-7"
            onClick={() => handleOpenChange(false)}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
