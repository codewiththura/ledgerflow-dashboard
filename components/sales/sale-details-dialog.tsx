"use client";

import React, { useMemo, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { formatCurrency, getTodayIsoDate } from "@/lib/format";
import {
  getInstallmentSummary,
  mergeProductItems,
  resolveSaleAccountId,
} from "@/lib/sales-utils";
import { updateSaleTransaction } from "@/services/sales.service";
import type { Account } from "@/types/account";
import type { Sale } from "@/types/transaction";

interface SaleDetailsDialogProps {
  sale: Sale | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Pick<Account, "id" | "name">[];
  onSaleUpdated: (updated: Sale) => void;
  onRefresh: () => Promise<void>;
}

export function SaleDetailsDialog({
  sale,
  open,
  onOpenChange,
  accounts,
  onSaleUpdated,
  onRefresh,
}: SaleDetailsDialogProps) {
  const [payingInstallmentId, setPayingInstallmentId] = useState<string | null>(
    null
  );
  const [payingAccountId, setPayingAccountId] = useState("");
  const [payingDate, setPayingDate] = useState(getTodayIsoDate());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mergedProducts = useMemo(
    () => (sale?.products ? mergeProductItems(sale.products) : []),
    [sale]
  );

  const installmentSummary = useMemo(
    () => getInstallmentSummary(sale?.installments),
    [sale]
  );

  const handleMarkInstallmentPaid = async (instId: string) => {
    if (!sale || !payingAccountId) return;
    setError(null);
    setSubmitting(true);

    try {
      const selectedAcc = accounts.find((a) => a.id === payingAccountId);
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

      const oldSaleWithAccount: Sale = {
        ...sale,
        accountId: resolveSaleAccountId(sale, accounts),
      };

      await updateSaleTransaction(sale.id, updatedSale, oldSaleWithAccount);
      onSaleUpdated(updatedSale);
      setPayingInstallmentId(null);
      await onRefresh();
    } catch (err) {
      console.error("Error marking installment as paid:", err);
      setError("Failed to record installment payment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-[450px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Sale Details</DialogTitle>
          <DialogDescription>
            Full breakdown for {sale?.customerSocialName || "No Name"}
          </DialogDescription>
        </DialogHeader>

        {sale && (
          <div className="space-y-4 py-4 font-sans text-sm">
            {error && (
              <Alert variant="destructive">
                <AlertTitle>Error</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="grid grid-cols-2 gap-y-2 border-b border-border pb-3">
              <span className="text-muted-foreground">Date:</span>
              <span className="text-right font-medium">{sale.date}</span>
              <span className="text-muted-foreground">Customer:</span>
              <span className="text-right font-medium">
                {sale.customerSocialName || "-"}
              </span>
              <span className="text-muted-foreground">Customer Email:</span>
              <span className="text-right font-medium break-all">
                {sale.customerEmail}
              </span>
              {sale.customerChannel && (
                <>
                  <span className="text-muted-foreground">Source Channel:</span>
                  <span className="text-right font-medium capitalize">
                    {sale.customerChannel}
                  </span>
                </>
              )}
              <span className="text-muted-foreground">Transaction Name:</span>
              <span className="text-right font-medium">
                {sale.transactionName}
              </span>
              <span className="text-muted-foreground">Method:</span>
              <span className="text-right font-medium">
                {sale.transactionMethod}
              </span>
            </div>

            {sale.saleType === "service" ? (
              <div className="space-y-3">
                <div>
                  <span className="font-bold text-xs text-muted-foreground uppercase tracking-wider block mb-1">
                    Service &amp; Payments
                  </span>
                  <div className="bg-muted/30 p-2.5 rounded border border-border">
                    <div className="flex justify-between items-center text-xs sm:text-sm">
                      <span className="font-semibold text-foreground">
                        Service Name:
                      </span>
                      <span className="text-right font-medium">
                        {sale.serviceName}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs sm:text-sm mt-1">
                      <span className="font-semibold text-foreground">
                        Service Type:
                      </span>
                      <span className="text-right text-muted-foreground">
                        {sale.serviceType}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <span className="font-bold text-xs text-muted-foreground uppercase tracking-wider block mb-1">
                    Installments Checklist
                  </span>
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {sale.installments?.map((inst, idx) => (
                      <div
                        key={inst.id}
                        className="bg-muted/30 p-2.5 rounded border border-border space-y-2"
                      >
                        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                          <div className="w-full sm:w-12 text-xs font-semibold text-muted-foreground">
                            #{idx + 1}
                          </div>
                          <div className="flex-1 text-xs sm:text-sm font-bold text-foreground">
                            {formatCurrency(inst.amount)}
                          </div>
                          <div className="w-full sm:w-32 flex items-center justify-between sm:justify-end gap-2">
                            {inst.status === "Paid" ? (
                              <Badge className="bg-green-100 hover:bg-green-100 text-green-800 dark:bg-green-950/30 dark:text-green-400 border-none font-sans font-normal text-[10px] py-0 h-4">
                                Paid
                              </Badge>
                            ) : (
                              <>
                                <Badge className="bg-zinc-100 hover:bg-zinc-100 text-zinc-800 dark:bg-zinc-950/30 dark:text-zinc-400 border-none font-sans font-normal text-[10px] py-0 h-4">
                                  Pending
                                </Badge>
                                {payingInstallmentId !== inst.id && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setPayingInstallmentId(inst.id);
                                      setPayingAccountId(accounts[0]?.id || "");
                                      setPayingDate(getTodayIsoDate());
                                      setError(null);
                                    }}
                                    className="h-6 text-[10px] px-2 border-emerald-500/30 text-emerald-600 hover:bg-emerald-50/10 hover:text-emerald-500"
                                  >
                                    Mark as Paid
                                  </Button>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {inst.status === "Paid" && inst.transactionMethod && (
                          <div className="flex flex-col sm:flex-row gap-2 sm:pl-12 text-[10px] text-muted-foreground">
                            <div className="flex-1">
                              Account: {inst.transactionMethod}
                            </div>
                            <div className="w-full sm:w-32 text-left sm:text-right">
                              Paid Date: {inst.paidDate}
                            </div>
                          </div>
                        )}

                        {inst.status === "Pending" &&
                          payingInstallmentId === inst.id && (
                            <div className="flex flex-col gap-2 w-full mt-1 border-t border-border/60 pt-2 sm:pl-28">
                              <div className="flex gap-2">
                                <div className="flex-1">
                                  <Select
                                    value={payingAccountId}
                                    onValueChange={setPayingAccountId}
                                  >
                                    <SelectTrigger className="h-7 text-xs">
                                      <SelectValue placeholder="Select Account" />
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
                                <Input
                                  type="date"
                                  value={payingDate}
                                  onChange={(e) => setPayingDate(e.target.value)}
                                  className="h-7 text-xs w-28"
                                />
                              </div>
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setPayingInstallmentId(null)}
                                  disabled={submitting}
                                  className="h-6 text-[10px] px-2"
                                >
                                  Cancel
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() =>
                                    handleMarkInstallmentPaid(inst.id)
                                  }
                                  className="h-6 text-[10px] px-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                                  disabled={!payingAccountId || submitting}
                                >
                                  {submitting ? "Saving..." : "Confirm Paid"}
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
              <div className="space-y-2">
                <span className="font-bold text-xs text-muted-foreground uppercase tracking-wider block">
                  Products Breakdown
                </span>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {mergedProducts.map((p) => (
                    <div
                      key={p.productId}
                      className="flex justify-between items-center bg-muted/30 p-2 rounded border border-border"
                    >
                      <div className="flex flex-col">
                        <span className="font-medium text-xs sm:text-sm">
                          {p.name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Qty: {p.quantity} @ {formatCurrency(p.price)}
                        </span>
                      </div>
                      <span className="font-bold text-xs sm:text-sm">
                        {formatCurrency(p.price * p.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col items-end border-t border-border pt-4 space-y-1">
              <div className="flex gap-4">
                <span className="text-muted-foreground">Subtotal:</span>
                <span className="font-bold">
                  {formatCurrency(sale.subtotal)}
                </span>
              </div>
              {sale.discountAmount ? (
                <div className="flex gap-4 text-red-600 text-xs">
                  <span>Discount ({sale.discountName || "Applied"}):</span>
                  <span>-{formatCurrency(sale.discountAmount)}</span>
                </div>
              ) : null}
              {sale.note ? (
                <div className="text-xs text-muted-foreground max-w-full italic mt-2 self-start">
                  Note: {sale.note}
                </div>
              ) : null}
              <div className="flex gap-4 text-base font-bold">
                <span className="text-foreground">Total:</span>
                <span className="text-primary">
                  {formatCurrency(sale.total)}
                </span>
              </div>
              {sale.saleType === "service" && sale.paymentType === "Partial" && (
                <div className="flex gap-4 text-base font-bold text-amber-600">
                  <span>Remaining Amount:</span>
                  <span>{formatCurrency(installmentSummary.pendingAmount)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
