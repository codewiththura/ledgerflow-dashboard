"use client";

import React, { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { RequiredLabel } from "@/components/required-label";
import { formatCurrency, getErrorMessage } from "@/lib/format";
import {
  adjustAccountBalance,
  updateAdjustmentTransaction,
} from "@/services/accounts.service";
import type { Account, AccountAdjustment } from "@/types/account";

interface AdjustBalanceDialogProps {
  mode: "create" | "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
  adjustment?: AccountAdjustment | null;
  userId: string;
  userEmail: string;
}

function AdjustBalanceBody({
  mode,
  accounts,
  adjustment,
  userId,
  userEmail,
  onClose,
}: Omit<AdjustBalanceDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
}) {
  const isEdit = mode === "edit" && Boolean(adjustment);
  const [accountId, setAccountId] = useState(
    isEdit && adjustment ? adjustment.accountId : accounts[0]?.id || ""
  );
  const [type, setType] = useState<"in" | "out">(
    isEdit && adjustment && adjustment.type === "out" ? "out" : "in"
  );
  const [amount, setAmount] = useState(
    isEdit && adjustment ? adjustment.amount.toString() : ""
  );
  const [reason, setReason] = useState(
    isEdit && adjustment ? adjustment.reason : ""
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = parseFloat(amount);
    const trimmedReason = reason.trim();

    if (!accountId) {
      setError("Please select an account.");
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Amount must be a valid positive number.");
      return;
    }
    if (!trimmedReason) {
      setError(
        isEdit
          ? "Reason is required."
          : "Please provide a reason for the adjustment."
      );
      return;
    }

    if (!isEdit && type === "out") {
      const selectedAcc = accounts.find((a) => a.id === accountId);
      if (selectedAcc && (selectedAcc.currentBalance || 0) < parsedAmount) {
        setError(
          `Insufficient funds in ${selectedAcc.name}. Available balance is ${formatCurrency(selectedAcc.currentBalance)}.`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isEdit && adjustment) {
        await updateAdjustmentTransaction(
          adjustment.id,
          { accountId, type, amount: parsedAmount, reason: trimmedReason },
          adjustment
        );
      } else {
        await adjustAccountBalance(
          accountId,
          type,
          parsedAmount,
          trimmedReason,
          userId,
          userEmail
        );
      }
      onClose();
    } catch (err) {
      console.error(err);
      setError(
        getErrorMessage(
          err,
          isEdit
            ? "Failed to update adjustment."
            : "Failed to adjust balance."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 py-4 font-sans text-sm">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-1">
        <RequiredLabel htmlFor={`${mode}-adjAccount`} required>
          Select Account
        </RequiredLabel>
        <Select value={accountId} onValueChange={setAccountId}>
          <SelectTrigger id={`${mode}-adjAccount`}>
            <SelectValue placeholder="Select Account" />
          </SelectTrigger>
          <SelectContent>
            {accounts.map((acc) => (
              <SelectItem key={acc.id} value={acc.id}>
                {acc.name} ({formatCurrency(acc.currentBalance)})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <RequiredLabel htmlFor={`${mode}-adjType`} required>
          Adjustment Type
        </RequiredLabel>
        <Select value={type} onValueChange={(v) => setType(v as "in" | "out")}>
          <SelectTrigger id={`${mode}-adjType`}>
            <SelectValue placeholder="Select Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="in">Cash In (+)</SelectItem>
            <SelectItem value="out">Cash Out (-)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <RequiredLabel htmlFor={`${mode}-adjAmount`} required>
          Amount (Ks)
        </RequiredLabel>
        <Input
          id={`${mode}-adjAmount`}
          type="number"
          min="1"
          placeholder="10000"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </div>
      <div className="space-y-1">
        <RequiredLabel htmlFor={`${mode}-adjReason`} required>
          Reason / Note
        </RequiredLabel>
        <Input
          id={`${mode}-adjReason`}
          placeholder="E.g., Opening cache float, error correction"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
        />
      </div>
      <DialogFooter className="pt-2">
        <Button
          type="button"
          variant="ghost"
          onClick={onClose}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting
            ? isEdit
              ? "Saving..."
              : "Processing..."
            : isEdit
              ? "Save Changes"
              : "Confirm Adjustment"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AdjustBalanceDialog(props: AdjustBalanceDialogProps) {
  const { mode, open, onOpenChange, adjustment } = props;
  const isEdit = mode === "edit";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[450px]">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit Account Adjustment" : "Adjust Account Balance"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Modify the balance adjustment details."
              : "Inject (Cash In) or extract (Cash Out) funds from an account."}
          </DialogDescription>
        </DialogHeader>
        {open && (!isEdit || adjustment) && (
          <AdjustBalanceBody
            key={`${mode}-${adjustment?.id ?? "new"}`}
            {...props}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
