"use client";

import React, { useState } from "react";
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
import { RequiredLabel } from "@/components/required-label";
import { formatCurrency, getErrorMessage, getTodayIsoDate } from "@/lib/format";
import { validateIncomeInput } from "@/lib/income-utils";
import {
  createIncomeTransaction,
  updateIncomeTransaction,
} from "@/services/incomes.service";
import type { Account } from "@/types/account";
import type { Income, IncomeType, VisibilityOption } from "@/types/transaction";

interface IncomeFormDialogProps {
  mode: "create" | "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  income?: Income | null;
  accounts: Account[];
  isAdmin: boolean;
  userId: string;
  userEmail: string;
  onSaved: () => Promise<void>;
}

function IncomeFormBody({
  mode,
  income,
  accounts,
  isAdmin,
  userId,
  userEmail,
  onClose,
  onSaved,
}: Omit<IncomeFormDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
}) {
  const isEdit = mode === "edit" && Boolean(income);

  const [title, setTitle] = useState(isEdit && income ? income.title : "");
  const [amount, setAmount] = useState(
    isEdit && income ? income.amount.toString() : ""
  );
  const [accountId, setAccountId] = useState(
    isEdit && income ? income.accountId || "" : ""
  );
  const effectiveAccountId = accountId || (!isEdit ? accounts[0]?.id || "" : "");
  const [date, setDate] = useState(
    isEdit && income ? income.date : getTodayIsoDate()
  );
  const [incomeType, setIncomeType] = useState<IncomeType>(
    isEdit && income?.incomeType ? income.incomeType : "business"
  );
  const [note, setNote] = useState(isEdit && income?.note ? income.note : "");
  const [visibility, setVisibility] = useState<VisibilityOption>(
    isEdit && income ? (income.shared ? "Shared" : "Only Me") : "Shared"
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = validateIncomeInput({
      title,
      amount,
      accountId: effectiveAccountId,
      date,
    });
    if (!validation.isValid) {
      setFormError(validation.error);
      return;
    }

    setSubmitting(true);
    try {
      const isShared = isAdmin ? visibility === "Shared" : true;

      if (isEdit && income) {
        await updateIncomeTransaction(
          income.id,
          {
            title: title.trim(),
            amount: validation.parsedAmount,
            accountId: effectiveAccountId,
            date,
            incomeType,
            note: note.trim(),
            shared: isShared,
            updatedAt: new Date().toISOString(),
            updatedBy: userId,
          },
          income
        );
      } else {
        await createIncomeTransaction(
          {
            title: title.trim(),
            amount: validation.parsedAmount,
            date,
            incomeType,
            note: note.trim(),
            shared: isShared,
            createdBy: userId,
            createdByEmail: userEmail,
            createdAt: new Date().toISOString(),
          },
          effectiveAccountId
        );
      }

      onClose();
      await onSaved();
    } catch (err) {
      console.error(
        isEdit
          ? "Error updating custom income:"
          : "Error creating custom income:",
        err
      );
      setFormError(
        getErrorMessage(
          err,
          isEdit
            ? "Failed to update custom income."
            : "Failed to record custom income."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const idPrefix = isEdit ? "editIncome" : "income";

  return (
    <form onSubmit={handleSubmit} className="space-y-4 py-2 font-sans">
      {formError && (
        <Alert variant="destructive">
          <AlertTitle>Validation Error</AlertTitle>
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-1">
        <RequiredLabel htmlFor={`${idPrefix}Title`} required>
          Income Title
        </RequiredLabel>
        <Input
          id={`${idPrefix}Title`}
          placeholder="e.g. Consulting Fee, Investment Return, Capital Injection"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <RequiredLabel htmlFor={`${idPrefix}Amount`} required>
            Amount (Ks)
          </RequiredLabel>
          <Input
            id={`${idPrefix}Amount`}
            type="number"
            min="1"
            placeholder="100000"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1">
          <RequiredLabel htmlFor={`${idPrefix}Account`} required>
            Deposit Account
          </RequiredLabel>
          <Select value={effectiveAccountId} onValueChange={setAccountId}>
            <SelectTrigger id={`${idPrefix}Account`}>
              <SelectValue placeholder="Select account" />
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
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <RequiredLabel htmlFor={`${idPrefix}Date`} required>
            Date
          </RequiredLabel>
          <Input
            id={`${idPrefix}Date`}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1">
          <RequiredLabel htmlFor={`${idPrefix}Type`}>
            Category / Type
          </RequiredLabel>
          <Select
            value={incomeType}
            onValueChange={(val) => setIncomeType(val as IncomeType)}
          >
            <SelectTrigger id={`${idPrefix}Type`}>
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="business">Business</SelectItem>
              <SelectItem value="personal">Personal</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1">
        <RequiredLabel htmlFor={`${idPrefix}Note`}>
          Note (Optional)
        </RequiredLabel>
        <Input
          id={`${idPrefix}Note`}
          placeholder="Reference number, customer note, or details..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {isAdmin && (
        <div className="space-y-1">
          <RequiredLabel htmlFor={`${idPrefix}Visibility`}>
            Visibility
          </RequiredLabel>
          <Select
            value={visibility}
            onValueChange={(val) => setVisibility(val as VisibilityOption)}
          >
            <SelectTrigger id={`${idPrefix}Visibility`}>
              <SelectValue placeholder="Visibility" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Shared">Shared (Team-wide)</SelectItem>
              <SelectItem value="Only Me">Only Me (Private)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      <DialogFooter className="pt-2">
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
          disabled={submitting}
          className="bg-primary hover:bg-primary/90 text-primary-foreground"
        >
          {submitting
            ? isEdit
              ? "Updating..."
              : "Saving..."
            : isEdit
              ? "Update Income"
              : "Save Income"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function IncomeFormDialog(props: IncomeFormDialogProps) {
  const { mode, open, onOpenChange, income } = props;
  const isEdit = mode === "edit";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit Custom Income" : "Add Custom Income"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Modify details. Balance adjustments will be applied atomically to maintain accuracy."
              : "Record custom income and update deposit account balance in real-time."}
          </DialogDescription>
        </DialogHeader>
        {open && (!isEdit || income) && (
          <IncomeFormBody
            key={`${mode}-${income?.id ?? "new"}`}
            {...props}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
