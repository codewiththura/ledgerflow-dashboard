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
import { RequiredLabel } from "@/components/required-label";
import { getErrorMessage } from "@/lib/format";
import {
  createAccount,
  updateAccountDetails,
} from "@/services/accounts.service";
import type { Account } from "@/types/account";

interface AccountFormDialogProps {
  mode: "create" | "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account?: Account | null;
  userId: string;
  userEmail: string;
}

function AccountFormBody({
  mode,
  account,
  userId,
  userEmail,
  onClose,
}: Omit<AccountFormDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
}) {
  const isEdit = mode === "edit" && Boolean(account);
  const [name, setName] = useState(isEdit && account ? account.name : "");
  const [initialBalance, setInitialBalance] = useState(
    isEdit && account ? account.initialBalance.toString() : "0"
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const parsedInitial = parseFloat(initialBalance);

    if (!trimmedName) {
      setError("Account name is required.");
      return;
    }
    if (!Number.isFinite(parsedInitial) || parsedInitial < 0) {
      setError("Initial balance must be 0 or a positive number.");
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit && account) {
        await updateAccountDetails(
          account.id,
          account.name,
          trimmedName,
          account.initialBalance,
          parsedInitial,
          userId,
          userEmail
        );
      } else {
        await createAccount(trimmedName, parsedInitial, userId);
      }
      onClose();
    } catch (err) {
      console.error(err);
      setError(
        getErrorMessage(
          err,
          isEdit
            ? "Failed to update account details."
            : "Failed to create account."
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
        <RequiredLabel htmlFor={`${mode}-accName`} required>
          Account Name
        </RequiredLabel>
        <Input
          id={`${mode}-accName`}
          placeholder="E.g., WavePay, CityCash"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </div>
      <div className="space-y-1">
        <RequiredLabel htmlFor={`${mode}-accInitial`} required>
          Initial Balance (Ks)
        </RequiredLabel>
        <Input
          id={`${mode}-accInitial`}
          type="number"
          min="0"
          placeholder="0"
          value={initialBalance}
          onChange={(e) => setInitialBalance(e.target.value)}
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
              : "Creating..."
            : isEdit
              ? "Save Changes"
              : "Create Account"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AccountFormDialog(props: AccountFormDialogProps) {
  const { mode, open, onOpenChange, account } = props;
  const isEdit = mode === "edit";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit Account Details" : "Add Financial Account"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Modify the financial account name or initial float balance."
              : "Create a new named account for tracking sale transaction entries."}
          </DialogDescription>
        </DialogHeader>
        {open && (!isEdit || account) && (
          <AccountFormBody
            key={`${mode}-${account?.id ?? "new"}`}
            {...props}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
