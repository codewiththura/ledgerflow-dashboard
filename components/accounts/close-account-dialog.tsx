"use client";

import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { RequiredLabel } from "@/components/required-label";
import { AlertTriangle, Archive, ArrowRightLeft, Lock } from "lucide-react";
import { closeAccountTransaction, type Account } from "@/lib/accounts-db";

interface CloseAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: Account | null;
  activeAccounts: Account[];
  isDefaultAccount: boolean;
  userId: string;
  userEmail: string;
}

export function CloseAccountDialog({
  open,
  onOpenChange,
  account,
  activeAccounts,
  isDefaultAccount,
  userId,
  userEmail,
}: CloseAccountDialogProps) {
  const otherActiveAccounts = useMemo(
    () => activeAccounts.filter((a) => a.id !== account?.id),
    [activeAccounts, account]
  );

  const [mode, setMode] = useState<"transfer" | "freeze">(
    otherActiveAccounts.length > 0 ? "transfer" : "freeze"
  );
  const [targetAccountId, setTargetAccountId] = useState(
    otherActiveAccounts[0]?.id || ""
  );
  const [feeType, setFeeType] = useState<"none" | "percent" | "fixed">("none");
  const [feeRate, setFeeRate] = useState("0");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const currentBalance = account?.currentBalance || 0;
  const isNegative = currentBalance < 0;
  const hasPositiveBalance = currentBalance > 0;

  const activeTargetId =
    targetAccountId && otherActiveAccounts.some((a) => a.id === targetAccountId)
      ? targetAccountId
      : otherActiveAccounts[0]?.id || "";

  const feeAmount = useMemo(() => {
    const rate = parseFloat(feeRate) || 0;
    if (!hasPositiveBalance || mode !== "transfer" || feeType === "none" || rate <= 0) {
      return 0;
    }
    if (feeType === "percent") {
      return Math.round(((currentBalance * rate) / 100) * 100) / 100;
    }
    return rate;
  }, [currentBalance, hasPositiveBalance, mode, feeType, feeRate]);

  const netTransferAmount = Math.max(0, currentBalance - feeAmount);
  const canSubmit =
    Boolean(account) &&
    !isDefaultAccount &&
    !isNegative &&
    (!hasPositiveBalance ||
      mode === "freeze" ||
      (mode === "transfer" && Boolean(activeTargetId) && feeAmount <= currentBalance));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    setError(null);

    if (isDefaultAccount) {
      setError(
        "This is the current default account. Change the default account in Settings first."
      );
      return;
    }
    if (isNegative) {
      setError(
        "Cannot close an account with a negative balance. Adjust or settle it to Ks 0 or above first."
      );
      return;
    }
    if (hasPositiveBalance && mode === "transfer") {
      if (!activeTargetId) {
        setError("Select an active destination account.");
        return;
      }
      if (feeAmount > currentBalance) {
        setError("Transfer fee cannot exceed the account balance.");
        return;
      }
    }

    setSubmitting(true);
    try {
      await closeAccountTransaction({
        accountId: account.id,
        mode: hasPositiveBalance ? mode : "freeze",
        targetAccountId:
          hasPositiveBalance && mode === "transfer" ? activeTargetId : undefined,
        transferFeeType: feeType,
        transferFeeRate: parseFloat(feeRate) || 0,
        transferFeeAmount: feeAmount,
        reason,
        closedBy: userId,
        closedByEmail: userEmail,
      });
      onOpenChange(false);
    } catch (err) {
      console.warn("Close account error:", err);
      setError(
        err instanceof Error ? err.message : "Failed to close account."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="sm:max-w-[460px] p-0 gap-0 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]"
      >
        <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
          <DialogTitle className="text-sm font-semibold flex items-center gap-2">
            <Archive className="h-4 w-4 text-muted-foreground" />
            Close Account: {account?.name}
          </DialogTitle>
        </DialogHeader>

        <form
          id="close-account-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4"
        >
          {error && (
            <Alert variant="destructive" className="py-2">
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}

          {isDefaultAccount && (
            <Alert variant="destructive" className="py-2">
              <AlertDescription className="text-xs flex items-start gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>
                  This is currently set as the global{" "}
                  <strong>Default Account</strong> in Settings. Select another
                  default account in Settings before closing this one.
                </span>
              </AlertDescription>
            </Alert>
          )}

          <div className="rounded-md border border-border bg-muted/30 px-3 py-2.5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Current Balance</span>
            <span
              className={`font-semibold tabular-nums text-sm ${
                isNegative
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-foreground"
              }`}
            >
              Ks {currentBalance.toLocaleString()}
            </span>
          </div>

          {isNegative && (
            <Alert variant="destructive" className="py-2">
              <AlertDescription className="text-xs">
                Negative balance must be settled or adjusted to Ks 0 or above
                before closing this account.
              </AlertDescription>
            </Alert>
          )}

          {!isDefaultAccount && hasPositiveBalance && (
            <div className="space-y-2.5">
              <RequiredLabel required>Remaining Balance Action</RequiredLabel>

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setMode("transfer")}
                  disabled={otherActiveAccounts.length === 0}
                  className={`text-left rounded-lg border p-3 transition-colors ${
                    mode === "transfer"
                      ? "border-primary bg-primary/5"
                      : "border-border hover:bg-muted/40"
                  } ${
                    otherActiveAccounts.length === 0
                      ? "opacity-50 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <ArrowRightLeft className="h-3.5 w-3.5 text-emerald-500" />
                    Transfer balance & close (Recommended)
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Moves the balance to another active account so this account
                    closes cleanly at Ks 0.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode("freeze")}
                  className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                    mode === "freeze"
                      ? "border-primary bg-primary/5"
                      : "border-border hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <Lock className="h-3.5 w-3.5 text-amber-500" />
                    Keep balance frozen & close
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Keeps Ks {currentBalance.toLocaleString()} recorded inside
                    this account while blocking all new money in or out.
                  </p>
                </button>
              </div>

              {mode === "transfer" && otherActiveAccounts.length > 0 && (
                <div className="space-y-3 pt-1 border-t border-border">
                  <div className="space-y-1.5 pt-2">
                    <RequiredLabel htmlFor="close-target" required>
                      Transfer To Account
                    </RequiredLabel>
                    <Select
                      value={activeTargetId}
                      onValueChange={setTargetAccountId}
                    >
                      <SelectTrigger id="close-target" className="w-full">
                        <SelectValue placeholder="Select destination account" />
                      </SelectTrigger>
                      <SelectContent>
                        {otherActiveAccounts.map((acc) => (
                          <SelectItem key={acc.id} value={acc.id}>
                            {acc.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <RequiredLabel htmlFor="close-fee-type">
                        Fee Type
                      </RequiredLabel>
                      <Select
                        value={feeType}
                        onValueChange={(val: "none" | "percent" | "fixed") => {
                          setFeeType(val);
                          setFeeRate("0");
                        }}
                      >
                        <SelectTrigger id="close-fee-type" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No Fee</SelectItem>
                          <SelectItem value="percent">Percent (%)</SelectItem>
                          <SelectItem value="fixed">Fixed (Ks)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <RequiredLabel htmlFor="close-fee-rate">
                        {feeType === "percent" ? "Rate (%)" : "Fee (Ks)"}
                      </RequiredLabel>
                      <Input
                        id="close-fee-rate"
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={feeType === "none"}
                        value={feeRate}
                        onChange={(e) => setFeeRate(e.target.value)}
                        className="text-right tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="bg-muted/40 px-3 py-2 rounded-md border border-border text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Closing Balance
                      </span>
                      <span className="tabular-nums font-medium">
                        Ks {currentBalance.toLocaleString()}
                      </span>
                    </div>
                    {feeAmount > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Transfer Fee
                        </span>
                        <span className="tabular-nums font-medium text-destructive">
                          -Ks {feeAmount.toLocaleString()}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-border pt-1 font-semibold">
                      <span>Destination Receives</span>
                      <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                        Ks {netTransferAmount.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {!isDefaultAccount && !isNegative && (
            <div className="space-y-1.5">
              <RequiredLabel htmlFor="close-reason">
                Reason (Optional)
              </RequiredLabel>
              <Input
                id="close-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="No longer in use, replaced wallet..."
              />
            </div>
          )}

          <p className="text-[11px] text-muted-foreground">
            All historical transactions stay preserved. You can reopen this
            account anytime.
          </p>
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
            form="close-account-form"
            size="sm"
            variant="destructive"
            disabled={!canSubmit || submitting}
            className="flex-1 sm:flex-none h-10 sm:h-7"
          >
            {submitting ? "Closing..." : "Close Account"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
