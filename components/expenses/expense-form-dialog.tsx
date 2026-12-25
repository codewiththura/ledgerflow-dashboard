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
import { validateExpenseInput } from "@/lib/expense-utils";
import { getErrorMessage, getTodayIsoDate } from "@/lib/format";
import {
  createExpenseTransaction,
  updateExpenseTransaction,
} from "@/services/expenses.service";
import type { Account } from "@/types/account";
import type { Expense, ExpenseType, VisibilityOption } from "@/types/transaction";

interface ExpenseFormDialogProps {
  mode: "create" | "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expense?: Expense | null;
  accounts: Account[];
  isAdmin: boolean;
  userId: string;
  onSaved: () => Promise<void>;
}

function ExpenseFormBody({
  mode,
  expense,
  accounts,
  isAdmin,
  userId,
  onClose,
  onSaved,
}: Omit<ExpenseFormDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
}) {
  const isEdit = mode === "edit" && Boolean(expense);

  const [title, setTitle] = useState(isEdit && expense ? expense.title : "");
  const [amount, setAmount] = useState(
    isEdit && expense ? expense.amount.toString() : ""
  );
  const [accountId, setAccountId] = useState(
    isEdit && expense ? expense.accountId || "" : ""
  );
  const effectiveAccountId = accountId || (!isEdit ? accounts[0]?.id || "" : "");
  const [expenseType, setExpenseType] = useState<ExpenseType>(
    isEdit && expense?.expenseType ? expense.expenseType : "business"
  );
  const [date, setDate] = useState(
    isEdit && expense ? expense.date : getTodayIsoDate()
  );
  const [note, setNote] = useState(isEdit && expense ? expense.note : "");
  const [visibility, setVisibility] = useState<VisibilityOption>(
    isEdit && expense ? (expense.shared ? "Shared" : "Only Me") : "Shared"
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = validateExpenseInput({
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
      if (isEdit && expense) {
        const updatedFields: Partial<Expense> & {
          accountId: string;
          amount: number;
        } = {
          title: title.trim(),
          amount: validation.parsedAmount,
          date,
          note: note.trim(),
          expenseType,
          accountId: effectiveAccountId,
        };

        if (isAdmin) {
          updatedFields.shared = visibility === "Shared";
        }

        await updateExpenseTransaction(expense.id, updatedFields, expense);
      } else {
        const isShared = isAdmin ? visibility === "Shared" : true;
        await createExpenseTransaction(
          {
            title: title.trim(),
            amount: validation.parsedAmount,
            date,
            note: note.trim(),
            shared: isShared,
            createdBy: userId,
            createdAt: new Date().toISOString(),
            expenseType,
          },
          effectiveAccountId
        );
      }

      onClose();
      await onSaved();
    } catch (err) {
      console.error(
        isEdit ? "Error updating expense:" : "Error creating expense:",
        err
      );
      setFormError(
        getErrorMessage(
          err,
          isEdit ? "Failed to update expense." : "Failed to save expense."
        )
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
      <div className="space-y-2">
        <RequiredLabel htmlFor={`${idPrefix}title`} required>
          Expense Title
        </RequiredLabel>
        <Input
          id={`${idPrefix}title`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="E.g. Office rent, utilities"
          required
        />
      </div>
      <div className="space-y-2">
        <RequiredLabel htmlFor={`${idPrefix}amount`} required>
          Amount
        </RequiredLabel>
        <Input
          id={`${idPrefix}amount`}
          type="number"
          step="0.01"
          min="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.00"
          required
        />
      </div>
      <div className="space-y-2">
        <RequiredLabel htmlFor={`${idPrefix}accountId`} required>
          Payment Account
        </RequiredLabel>
        <Select value={effectiveAccountId} onValueChange={setAccountId}>
          <SelectTrigger id={`${idPrefix}accountId`}>
            <SelectValue placeholder="Select payment account" />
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
      <div className="space-y-2">
        <RequiredLabel htmlFor={`${idPrefix}expenseType`} required>
          Expense Type
        </RequiredLabel>
        <Select
          value={expenseType}
          onValueChange={(val) => setExpenseType(val as ExpenseType)}
        >
          <SelectTrigger id={`${idPrefix}expenseType`}>
            <SelectValue placeholder="Select type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="business">Business</SelectItem>
            <SelectItem value="personal">Personal</SelectItem>
          </SelectContent>
        </Select>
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
      <div className="space-y-2">
        <RequiredLabel htmlFor={`${idPrefix}note`}>
          Notes (Optional)
        </RequiredLabel>
        <Input
          id={`${idPrefix}note`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Additional details"
        />
      </div>
      {isAdmin && (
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
      )}
      <DialogFooter className="pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting
            ? "Saving..."
            : isEdit
              ? "Save Changes"
              : "Save Expense"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ExpenseFormDialog(props: ExpenseFormDialogProps) {
  const { mode, open, onOpenChange, expense } = props;
  const isEdit = mode === "edit";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-[425px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Expense" : "Add New Expense"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update the details of this expense."
              : "Enter spend details below."}
          </DialogDescription>
        </DialogHeader>
        {open && (!isEdit || expense) && (
          <ExpenseFormBody
            key={`${mode}-${expense?.id ?? "new"}`}
            {...props}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
