"use client";

import React, { useMemo, useState } from "react";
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
import { calculateTransferFee } from "@/lib/accounts-utils";
import { formatCurrency, getErrorMessage } from "@/lib/format";
import { transferAccountFunds } from "@/services/accounts.service";
import type { Account, TransferFeeType } from "@/types/account";

interface TransferFundsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
  userId: string;
  userEmail: string;
}

function TransferFundsBody({
  accounts,
  userId,
  userEmail,
  onClose,
}: Omit<TransferFundsDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
}) {
  const [sourceAccountId, setSourceAccountId] = useState(
    accounts[0]?.id || ""
  );
  const [targetAccountId, setTargetAccountId] = useState(
    accounts[1]?.id || ""
  );
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [feeType, setFeeType] = useState<TransferFeeType>("none");
  const [feeRate, setFeeRate] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [transferring, setTransferring] = useState(false);

  const parsedAmount = parseFloat(amount) || 0;
  const parsedRate = parseFloat(feeRate) || 0;

  const feeAmount = useMemo(
    () => calculateTransferFee(parsedAmount, feeType, parsedRate),
    [parsedAmount, feeType, parsedRate]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedReason = reason.trim();

    if (!sourceAccountId || !targetAccountId) {
      setError("Please select both source and target accounts.");
      return;
    }
    if (sourceAccountId === targetAccountId) {
      setError("Source and target accounts must be different.");
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Amount must be a valid positive number.");
      return;
    }
    if (!trimmedReason) {
      setError("Please provide a reason for the transfer.");
      return;
    }

    const totalDeduction = parsedAmount + feeAmount;
    const sourceAcc = accounts.find((a) => a.id === sourceAccountId);
    if (sourceAcc && (sourceAcc.currentBalance || 0) < totalDeduction) {
      setError(
        `Insufficient funds in ${sourceAcc.name}. Available balance is ${formatCurrency(sourceAcc.currentBalance)}. Required deduction (including fee) is ${formatCurrency(totalDeduction)}.`
      );
      return;
    }

    setTransferring(true);
    try {
      await transferAccountFunds(
        sourceAccountId,
        targetAccountId,
        parsedAmount,
        trimmedReason,
        userId,
        userEmail,
        feeType,
        parsedRate,
        feeAmount
      );
      onClose();
    } catch (err) {
      console.error(err);
      setError(getErrorMessage(err, "Failed to transfer funds."));
    } finally {
      setTransferring(false);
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
        <RequiredLabel htmlFor="transferSource" required>
          Source Account (From)
        </RequiredLabel>
        <Select
          value={sourceAccountId}
          onValueChange={(val) => {
            setSourceAccountId(val);
            if (val === targetAccountId) {
              const other = accounts.find((a) => a.id !== val);
              setTargetAccountId(other?.id || "");
            }
          }}
        >
          <SelectTrigger id="transferSource">
            <SelectValue placeholder="Select Source Account" />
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
        <RequiredLabel htmlFor="transferTarget" required>
          Target Account (To)
        </RequiredLabel>
        <Select value={targetAccountId} onValueChange={setTargetAccountId}>
          <SelectTrigger id="transferTarget">
            <SelectValue placeholder="Select Target Account" />
          </SelectTrigger>
          <SelectContent>
            {accounts
              .filter((acc) => acc.id !== sourceAccountId)
              .map((acc) => (
                <SelectItem key={acc.id} value={acc.id}>
                  {acc.name} ({formatCurrency(acc.currentBalance)})
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1">
        <RequiredLabel htmlFor="transferAmount" required>
          Amount (Ks)
        </RequiredLabel>
        <Input
          id="transferAmount"
          type="number"
          min="1"
          placeholder="50000"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <RequiredLabel htmlFor="transferFeeType">Fee Type</RequiredLabel>
          <Select
            value={feeType}
            onValueChange={(val) => {
              setFeeType(val as TransferFeeType);
              setFeeRate("0");
            }}
          >
            <SelectTrigger id="transferFeeType">
              <SelectValue placeholder="Select Fee Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No Fee</SelectItem>
              <SelectItem value="percent">Percentage (%)</SelectItem>
              <SelectItem value="fixed">Fixed Amount (Ks)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <RequiredLabel htmlFor="transferFeeRate">
            {feeType === "percent" ? "Rate (%)" : "Fee (Ks)"}
          </RequiredLabel>
          <Input
            id="transferFeeRate"
            type="number"
            min="0"
            step="0.01"
            disabled={feeType === "none"}
            value={feeRate}
            onChange={(e) => setFeeRate(e.target.value)}
          />
        </div>
      </div>

      {feeType !== "none" && (
        <div className="bg-muted/40 p-2.5 rounded border border-border/60 text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Transfer Amount:</span>
            <span className="font-semibold">
              {formatCurrency(parsedAmount)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Transfer Fee:</span>
            <span className="font-semibold text-rose-600">
              {formatCurrency(feeAmount)}
            </span>
          </div>
          <div className="flex justify-between border-t border-border/60 pt-1 text-sm font-bold mt-1">
            <span>Total Source Deduction:</span>
            <span className="text-primary">
              {formatCurrency(parsedAmount + feeAmount)}
            </span>
          </div>
        </div>
      )}

      <div className="space-y-1">
        <RequiredLabel htmlFor="transferReason" required>
          Reason / Note
        </RequiredLabel>
        <Input
          id="transferReason"
          placeholder="E.g., Float rebalancing, settlement"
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
          disabled={transferring}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={transferring}>
          {transferring ? "Transferring..." : "Confirm Transfer"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function TransferFundsDialog(props: TransferFundsDialogProps) {
  const { open, onOpenChange } = props;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[450px]">
        <DialogHeader>
          <DialogTitle>Transfer Funds</DialogTitle>
          <DialogDescription>
            Transfer money directly from one account to another.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <TransferFundsBody
            {...props}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
