"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { collection, onSnapshot, query, orderBy } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/auth-context";
import { useSettings } from "@/context/settings-context";
import { canManageAccounts } from "@/lib/permissions";
import { NavLayout } from "@/components/nav-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RequiredLabel } from "@/components/required-label";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DataErrorState } from "@/components/data-error-state";
import { CloseAccountDialog } from "@/components/accounts/close-account-dialog";
import { filterActiveAccounts, isAccountClosed } from "@/lib/account-access";
import { getActionErrorMessage } from "@/lib/firestore-error";
import {
  Archive,
  ArchiveRestore,
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Loader2,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  type Account,
  type AccountAdjustment,
  createAccount,
  adjustAccountBalance,
  initializeDefaultAccounts,
  reopenAccount,
  updateAdjustmentTransaction,
  deleteAdjustmentTransaction,
  updateAccountDetails,
  transferAccountFunds,
} from "@/lib/accounts-db";

interface ExpenseRecord {
  id: string;
  accountId?: string;
  amount?: number;
}

interface IncomeRecord {
  id: string;
  accountId?: string;
  amount?: number;
}

interface SaleInstallmentRecord {
  status?: string;
  accountId?: string;
  amount?: number;
}

interface SaleRecord {
  id: string;
  saleType?: string;
  accountId?: string;
  total?: number;
  installments?: SaleInstallmentRecord[];
}

function getErrorMessage(err: unknown, fallback: string): string {
  return getActionErrorMessage(err, fallback);
}

function getAdjustmentBadge(type: string) {
  if (type === "in") {
    return {
      label: "Cash In",
      icon: ArrowUpRight,
      className:
        "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 gap-1",
    };
  }
  if (type === "initial_balance") {
    return {
      label: "Initial Balance",
      icon: null,
      className:
        "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium text-muted-foreground",
    };
  }
  return {
    label: "Cash Out",
    icon: ArrowDownLeft,
    className:
      "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400 gap-1",
  };
}

export default function AccountsPage() {
  const { profile } = useAuth();
  const { defaultAccountId, formatDate, formatDateTime } = useSettings();
  const router = useRouter();
  const isAdmin = canManageAccounts(profile?.role);

  useEffect(() => {
    if (profile && !isAdmin) {
      router.replace("/dashboard");
    }
  }, [profile, isAdmin, router]);

  // Real-time states
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [adjustments, setAdjustments] = useState<AccountAdjustment[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [incomes, setIncomes] = useState<IncomeRecord[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [loadingAdjustments, setLoadingAdjustments] = useState(true);
  const [loadingExpenses, setLoadingExpenses] = useState(true);
  const [loadingIncomes, setLoadingIncomes] = useState(true);
  const [loadingSales, setLoadingSales] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [retryKey, setRetryKey] = useState(0);

  // Dialog open states
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [adjustDialogOpen, setAdjustDialogOpen] = useState(false);
  const [transferDialogOpen, setTransferDialogOpen] = useState(false);

  // Create Account form fields
  const [newAccountName, setNewAccountName] = useState("");
  const [newAccountInitialBalance, setNewAccountInitialBalance] = useState("0");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Adjust Balance form fields
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [adjustmentType, setAdjustmentType] = useState<"in" | "out">("in");
  const [adjustmentAmount, setAdjustmentAmount] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("");
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState(false);

  // Transfer Funds form fields
  const [transferSourceAccountId, setTransferSourceAccountId] = useState("");
  const [transferTargetAccountId, setTransferTargetAccountId] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferReason, setTransferReason] = useState("");
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferring, setTransferring] = useState(false);
  const [transferFeeType, setTransferFeeType] = useState<
    "none" | "percent" | "fixed"
  >("none");
  const [transferFeeRate, setTransferFeeRate] = useState("0");

  // Edit Account form fields
  const [editAccountOpen, setEditAccountOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editAccountName, setEditAccountName] = useState("");
  const [editAccountInitialBalance, setEditAccountInitialBalance] =
    useState("");
  const [editAccountError, setEditAccountError] = useState<string | null>(null);
  const [updatingAccount, setUpdatingAccount] = useState(false);

  // Edit Adjustment dialog fields
  const [editAdjOpen, setEditAdjOpen] = useState(false);
  const [editingAdj, setEditingAdj] = useState<AccountAdjustment | null>(null);
  const [editAdjAccountId, setEditAdjAccountId] = useState("");
  const [editAdjType, setEditAdjType] = useState<"in" | "out">("in");
  const [editAdjAmount, setEditAdjAmount] = useState("");
  const [editAdjReason, setEditAdjReason] = useState("");
  const [editAdjError, setEditAdjError] = useState<string | null>(null);
  const [updatingAdj, setUpdatingAdj] = useState(false);

  // Delete Adjustment confirm fields
  const [deleteAdjConfirmOpen, setDeleteAdjConfirmOpen] = useState(false);
  const [adjIdToDelete, setAdjIdToDelete] = useState<string | null>(null);
  const [deletingAdj, setDeletingAdj] = useState(false);

  // Close / Reopen Account dialog fields
  const [closeAccountOpen, setCloseAccountOpen] = useState(false);
  const [accountToClose, setAccountToClose] = useState<Account | null>(null);
  const [reopenConfirmOpen, setReopenConfirmOpen] = useState(false);
  const [accountToReopen, setAccountToReopen] = useState<Account | null>(null);
  const [reopeningAccount, setReopeningAccount] = useState(false);

  useEffect(() => {
    if (!profile || !isAdmin) return;

    let initialized = false;

    const unsubAccounts = onSnapshot(
      query(collection(db, "accounts"), orderBy("name", "asc")),
      (snapshot) => {
        if (snapshot.empty && !initialized) {
          initialized = true;
          void initializeDefaultAccounts(profile.uid);
        }
        const list: Account[] = [];
        snapshot.forEach((d) => {
          list.push({ id: d.id, ...d.data() } as Account);
        });
        setAccounts(list);
        setLoadingAccounts(false);
      },
      (err) => {
        console.warn("Accounts snapshot error:", err);
        setLoadError(err);
        setLoadingAccounts(false);
      }
    );

    const unsubAdjustments = onSnapshot(
      query(collection(db, "account_adjustments"), orderBy("createdAt", "desc")),
      (snapshot) => {
        const list: AccountAdjustment[] = [];
        snapshot.forEach((d) => {
          list.push({ id: d.id, ...d.data() } as AccountAdjustment);
        });
        setAdjustments(list);
        setLoadingAdjustments(false);
      },
      (err) => {
        console.warn("Adjustments snapshot error:", err);
        setLoadError(err);
        setLoadingAdjustments(false);
      }
    );

    const unsubExpenses = onSnapshot(
      query(collection(db, "expenses")),
      (snapshot) => {
        const list: ExpenseRecord[] = [];
        snapshot.forEach((d) => {
          list.push({ id: d.id, ...d.data() } as ExpenseRecord);
        });
        setExpenses(list);
        setLoadingExpenses(false);
      },
      (err) => {
        console.warn("Expenses snapshot error:", err);
        setLoadError(err);
        setLoadingExpenses(false);
      }
    );

    const unsubIncomes = onSnapshot(
      query(collection(db, "incomes")),
      (snapshot) => {
        const list: IncomeRecord[] = [];
        snapshot.forEach((d) => {
          list.push({ id: d.id, ...d.data() } as IncomeRecord);
        });
        setIncomes(list);
        setLoadingIncomes(false);
      },
      (err) => {
        console.warn("Incomes snapshot error:", err);
        setLoadError(err);
        setLoadingIncomes(false);
      }
    );

    const unsubSales = onSnapshot(
      query(collection(db, "sales")),
      (snapshot) => {
        const list: SaleRecord[] = [];
        snapshot.forEach((d) => {
          list.push({ id: d.id, ...d.data() } as SaleRecord);
        });
        setSales(list);
        setLoadingSales(false);
      },
      (err) => {
        console.warn("Sales snapshot error:", err);
        setLoadError(err);
        setLoadingSales(false);
      }
    );

    return () => {
      unsubAccounts();
      unsubAdjustments();
      unsubExpenses();
      unsubIncomes();
      unsubSales();
    };
  }, [profile, isAdmin, retryKey]);

  const activeAccounts = useMemo(
    () => filterActiveAccounts(accounts),
    [accounts]
  );

  const closedAccounts = useMemo(
    () => accounts.filter((a) => isAccountClosed(a)),
    [accounts]
  );

  const resolvedDefaultAccountId =
    defaultAccountId && activeAccounts.some((a) => a.id === defaultAccountId)
      ? defaultAccountId
      : activeAccounts[0]?.id || "";
  const activeAdjustAccountId = selectedAccountId || resolvedDefaultAccountId;
  const activeTransferSourceId =
    transferSourceAccountId || resolvedDefaultAccountId;
  const activeTransferTargetId =
    transferTargetAccountId &&
    transferTargetAccountId !== activeTransferSourceId &&
    activeAccounts.some((a) => a.id === transferTargetAccountId)
      ? transferTargetAccountId
      : activeAccounts.find((a) => a.id !== activeTransferSourceId)?.id || "";

  const transferFeeAmount = useMemo(() => {
    const base = parseFloat(transferAmount) || 0;
    const rate = parseFloat(transferFeeRate) || 0;
    if (transferFeeType === "none" || base <= 0 || rate <= 0) return 0;
    if (transferFeeType === "percent") {
      return Math.round(((base * rate) / 100) * 100) / 100;
    }
    return rate;
  }, [transferAmount, transferFeeType, transferFeeRate]);

  const cashOutByAccount = useMemo(() => {
    const map: Record<string, number> = {};
    accounts.forEach((acc) => {
      const accExpenses = expenses
        .filter((exp) => exp.accountId === acc.id)
        .reduce((sum, exp) => sum + (exp.amount || 0), 0);

      const accOutAdjustments = adjustments
        .filter((adj) => adj.accountId === acc.id && adj.type === "out")
        .reduce((sum, adj) => sum + (adj.amount || 0), 0);

      map[acc.id] = accExpenses + accOutAdjustments;
    });
    return map;
  }, [accounts, expenses, adjustments]);

  const cashInByAccount = useMemo(() => {
    const map: Record<string, number> = {};
    accounts.forEach((acc) => {
      let accSalesIncome = 0;
      sales.forEach((sale) => {
        if (sale.saleType === "service" && sale.installments) {
          sale.installments.forEach((inst) => {
            if (inst.status === "Paid" && inst.accountId === acc.id) {
              accSalesIncome += inst.amount || 0;
            }
          });
        } else if (sale.accountId === acc.id) {
          accSalesIncome += sale.total || 0;
        }
      });

      const accCustomIncome = incomes
        .filter((inc) => inc.accountId === acc.id)
        .reduce((sum, inc) => sum + (inc.amount || 0), 0);

      const accInAdjustments = adjustments
        .filter((adj) => adj.accountId === acc.id && adj.type === "in")
        .reduce((sum, adj) => sum + (adj.amount || 0), 0);

      map[acc.id] = accSalesIncome + accCustomIncome + accInAdjustments;
    });
    return map;
  }, [accounts, sales, incomes, adjustments]);

  const deleteDescription = useMemo(() => {
    if (!adjIdToDelete) return "";
    const adj = adjustments.find((a) => a.id === adjIdToDelete);
    if (adj?.isTransfer) {
      return "Both linked transfer log entries will be permanently deleted, and both account balances will be reverted.";
    }
    return "This balance adjustment will be permanently deleted and its effect reverted from the account balance.";
  }, [adjIdToDelete, adjustments]);

  const loadingFlows =
    loadingAdjustments || loadingExpenses || loadingIncomes || loadingSales;

  const handleRetryLoad = () => {
    setLoadError(null);
    setLoadingAccounts(true);
    setLoadingAdjustments(true);
    setLoadingExpenses(true);
    setLoadingIncomes(true);
    setLoadingSales(true);
    setRetryKey((k) => k + 1);
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const name = newAccountName.trim();
    const initialBal = parseFloat(newAccountInitialBalance);

    if (!name) {
      setCreateError("Account name is required.");
      return;
    }
    if (isNaN(initialBal) || initialBal < 0) {
      setCreateError("Initial balance must be 0 or a positive number.");
      return;
    }

    setCreating(true);
    try {
      await createAccount(name, initialBal, profile?.uid || "");
      setNewAccountName("");
      setNewAccountInitialBalance("0");
      setCreateDialogOpen(false);
    } catch (err) {
      console.warn("Create account error:", err);
      setCreateError(getErrorMessage(err, "Failed to create account."));
    } finally {
      setCreating(false);
    }
  };

  const handleAdjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdjustError(null);

    const amount = parseFloat(adjustmentAmount);
    const reason = adjustmentReason.trim();

    if (!activeAdjustAccountId) {
      setAdjustError("Please select an account.");
      return;
    }
    if (isNaN(amount) || amount <= 0) {
      setAdjustError("Amount must be a valid positive number.");
      return;
    }
    if (!reason) {
      setAdjustError("Please provide a reason for the adjustment.");
      return;
    }

    const selectedAcc = accounts.find((a) => a.id === activeAdjustAccountId);
    if (
      adjustmentType === "out" &&
      selectedAcc &&
      (selectedAcc.currentBalance || 0) < amount
    ) {
      setAdjustError(
        `Insufficient funds in ${selectedAcc.name}. Available balance is Ks ${selectedAcc.currentBalance.toLocaleString()}.`
      );
      return;
    }

    setAdjusting(true);
    try {
      await adjustAccountBalance(
        activeAdjustAccountId,
        adjustmentType,
        amount,
        reason,
        profile?.uid || "",
        profile?.email || ""
      );
      setAdjustmentAmount("");
      setAdjustmentReason("");
      setAdjustDialogOpen(false);
    } catch (err) {
      console.warn("Adjust balance error:", err);
      setAdjustError(getErrorMessage(err, "Failed to adjust balance."));
    } finally {
      setAdjusting(false);
    }
  };

  const handleTransferFunds = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferError(null);

    const amount = parseFloat(transferAmount);
    const reason = transferReason.trim();

    if (!activeTransferSourceId || !activeTransferTargetId) {
      setTransferError("Please select both source and target accounts.");
      return;
    }
    if (activeTransferSourceId === activeTransferTargetId) {
      setTransferError("Source and target accounts must be different.");
      return;
    }
    if (isNaN(amount) || amount <= 0) {
      setTransferError("Amount must be a valid positive number.");
      return;
    }
    if (!reason) {
      setTransferError("Please provide a reason for the transfer.");
      return;
    }

    const totalDeduction = amount + transferFeeAmount;
    const sourceAcc = accounts.find((a) => a.id === activeTransferSourceId);
    if (sourceAcc && (sourceAcc.currentBalance || 0) < totalDeduction) {
      setTransferError(
        `Insufficient funds in ${sourceAcc.name}. Available balance is Ks ${sourceAcc.currentBalance.toLocaleString()}. Required deduction (including fee) is Ks ${totalDeduction.toLocaleString()}.`
      );
      return;
    }

    setTransferring(true);
    try {
      await transferAccountFunds(
        activeTransferSourceId,
        activeTransferTargetId,
        amount,
        reason,
        profile?.uid || "",
        profile?.email || "",
        transferFeeType,
        parseFloat(transferFeeRate) || 0,
        transferFeeAmount
      );
      setTransferAmount("");
      setTransferReason("");
      setTransferFeeType("none");
      setTransferFeeRate("0");
      setTransferDialogOpen(false);
    } catch (err) {
      console.warn("Transfer funds error:", err);
      setTransferError(getErrorMessage(err, "Failed to transfer funds."));
    } finally {
      setTransferring(false);
    }
  };

  const handleOpenEditAccount = (acc: Account) => {
    setEditingAccount(acc);
    setEditAccountName(acc.name);
    setEditAccountInitialBalance(acc.initialBalance.toString());
    setEditAccountError(null);
    setEditAccountOpen(true);
  };

  const handleUpdateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditAccountError(null);

    const newName = editAccountName.trim();
    const newInitialBal = parseFloat(editAccountInitialBalance);

    if (!newName) {
      setEditAccountError("Account name is required.");
      return;
    }
    if (isNaN(newInitialBal) || newInitialBal < 0) {
      setEditAccountError("Initial balance must be 0 or a positive number.");
      return;
    }
    if (!editingAccount) return;

    setUpdatingAccount(true);
    try {
      await updateAccountDetails(
        editingAccount.id,
        editingAccount.name,
        newName,
        editingAccount.initialBalance,
        newInitialBal,
        profile?.uid || "",
        profile?.email || ""
      );
      setEditAccountOpen(false);
      setEditingAccount(null);
    } catch (err) {
      console.warn("Update account error:", err);
      setEditAccountError(
        getErrorMessage(err, "Failed to update account details.")
      );
    } finally {
      setUpdatingAccount(false);
    }
  };

  const handleOpenEditAdjustment = (adj: AccountAdjustment) => {
    if (adj.type === "initial_balance") return;
    setEditingAdj(adj);
    setEditAdjAccountId(adj.accountId);
    setEditAdjType(adj.type);
    setEditAdjAmount(adj.amount.toString());
    setEditAdjReason(adj.reason);
    setEditAdjError(null);
    setEditAdjOpen(true);
  };

  const handleUpdateAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdj) return;
    setEditAdjError(null);

    const amount = parseFloat(editAdjAmount);
    const reason = editAdjReason.trim();

    if (!editAdjAccountId) {
      setEditAdjError("Please select an account.");
      return;
    }
    if (isNaN(amount) || amount <= 0) {
      setEditAdjError("Amount must be a valid positive number.");
      return;
    }
    if (!reason) {
      setEditAdjError("Reason is required.");
      return;
    }

    setUpdatingAdj(true);
    try {
      await updateAdjustmentTransaction(
        editingAdj.id,
        {
          accountId: editAdjAccountId,
          type: editAdjType,
          amount,
          reason,
        },
        editingAdj
      );
      setEditAdjOpen(false);
      setEditingAdj(null);
    } catch (err) {
      console.warn("Update adjustment error:", err);
      setEditAdjError(getErrorMessage(err, "Failed to update adjustment."));
    } finally {
      setUpdatingAdj(false);
    }
  };

  const triggerDeleteAdjustment = (id: string) => {
    setAdjIdToDelete(id);
    setDeleteAdjConfirmOpen(true);
  };

  const handleConfirmDeleteAdjustment = async () => {
    if (!adjIdToDelete) return;
    const adjData = adjustments.find((a) => a.id === adjIdToDelete);
    if (!adjData) return;

    setDeletingAdj(true);
    setActionError(null);
    try {
      await deleteAdjustmentTransaction(adjIdToDelete, adjData);
      setDeleteAdjConfirmOpen(false);
      setAdjIdToDelete(null);
    } catch (err) {
      console.warn("Error deleting adjustment:", err);
      setActionError(err);
      setDeleteAdjConfirmOpen(false);
    } finally {
      setDeletingAdj(false);
    }
  };

  const handleOpenCloseAccount = (acc: Account) => {
    setAccountToClose(acc);
    setCloseAccountOpen(true);
  };

  const triggerReopenAccount = (acc: Account) => {
    setAccountToReopen(acc);
    setReopenConfirmOpen(true);
  };

  const handleConfirmReopenAccount = async () => {
    if (!accountToReopen) return;
    setReopeningAccount(true);
    setActionError(null);
    try {
      await reopenAccount(accountToReopen.id);
      setReopenConfirmOpen(false);
      setAccountToReopen(null);
    } catch (err) {
      console.warn("Error reopening account:", err);
      setActionError(err);
      setReopenConfirmOpen(false);
    } finally {
      setReopeningAccount(false);
    }
  };

  if (profile && !isAdmin) {
    return (
      <NavLayout>
        <div className="flex flex-col items-center justify-center py-24 text-center space-y-3 font-sans">
          <ShieldAlert className="h-10 w-10 text-destructive" />
          <h2 className="text-base font-semibold">Access Denied</h2>
          <p className="text-xs text-muted-foreground max-w-md">
            Only administrators are authorized to view the accounts page.
          </p>
        </div>
      </NavLayout>
    );
  }

  return (
    <NavLayout>
      <div className="space-y-4">
        {/* Compact Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground tabular-nums">
            {activeAccounts.length} active
            {closedAccounts.length > 0
              ? ` · ${closedAccounts.length} closed`
              : ""}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Dialog open={adjustDialogOpen} onOpenChange={setAdjustDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  <TrendingUp className="h-3.5 w-3.5" />
                  Adjust Balance
                </Button>
              </DialogTrigger>
              <DialogContent
                aria-describedby={undefined}
                className="sm:max-w-[440px] p-0 gap-0 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]"
              >
                <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
                  <DialogTitle className="text-sm font-semibold">
                    Adjust Balance
                  </DialogTitle>
                </DialogHeader>
                <form
                  id="adjust-balance-form"
                  onSubmit={handleAdjustBalance}
                  className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-3.5"
                >
                  {adjustError && (
                    <Alert variant="destructive" className="py-2">
                      <AlertDescription className="text-xs">
                        {adjustError}
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="adjustAccount" required>
                      Account
                    </RequiredLabel>
                    <Select
                      value={activeAdjustAccountId}
                      onValueChange={setSelectedAccountId}
                    >
                      <SelectTrigger id="adjustAccount" className="w-full">
                        <SelectValue placeholder="Select account" />
                      </SelectTrigger>
                      <SelectContent>
                        {activeAccounts.map((acc) => (
                          <SelectItem key={acc.id} value={acc.id}>
                            {acc.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <RequiredLabel htmlFor="adjustType" required>
                        Type
                      </RequiredLabel>
                      <Select
                        value={adjustmentType}
                        onValueChange={(val: "in" | "out") =>
                          setAdjustmentType(val)
                        }
                      >
                        <SelectTrigger id="adjustType" className="w-full">
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="in">Cash In (+)</SelectItem>
                          <SelectItem value="out">Cash Out (-)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <RequiredLabel htmlFor="adjustAmount" required>
                        Amount (Ks)
                      </RequiredLabel>
                      <Input
                        id="adjustAmount"
                        type="number"
                        min="1"
                        placeholder="0"
                        value={adjustmentAmount}
                        onChange={(e) => setAdjustmentAmount(e.target.value)}
                        className="text-right tabular-nums"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="adjustReason" required>
                      Reason
                    </RequiredLabel>
                    <Input
                      id="adjustReason"
                      placeholder="Opening float, correction"
                      value={adjustmentReason}
                      onChange={(e) => setAdjustmentReason(e.target.value)}
                      required
                    />
                  </div>
                </form>
                <DialogFooter className="shrink-0 mx-0 mb-0 rounded-none border-t border-border bg-muted/30 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 flex-row justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setAdjustDialogOpen(false)}
                    disabled={adjusting}
                    className="flex-1 sm:flex-none h-10 sm:h-7"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    form="adjust-balance-form"
                    size="sm"
                    disabled={adjusting}
                    className="flex-1 sm:flex-none h-10 sm:h-7"
                  >
                    {adjusting ? "Saving..." : "Confirm"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Dialog
              open={transferDialogOpen}
              onOpenChange={setTransferDialogOpen}
            >
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  Transfer Funds
                </Button>
              </DialogTrigger>
              <DialogContent
                aria-describedby={undefined}
                className="sm:max-w-[460px] p-0 gap-0 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]"
              >
                <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
                  <DialogTitle className="text-sm font-semibold">
                    Transfer Funds
                  </DialogTitle>
                </DialogHeader>
                <form
                  id="transfer-funds-form"
                  onSubmit={handleTransferFunds}
                  className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-3.5"
                >
                  {transferError && (
                    <Alert variant="destructive" className="py-2">
                      <AlertDescription className="text-xs">
                        {transferError}
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="transferSource" required>
                      From Account
                    </RequiredLabel>
                    <Select
                      value={activeTransferSourceId}
                      onValueChange={(val) => {
                        setTransferSourceAccountId(val);
                        if (val === activeTransferTargetId) {
                          const other = accounts.find((a) => a.id !== val);
                          setTransferTargetAccountId(other?.id || "");
                        }
                      }}
                    >
                      <SelectTrigger id="transferSource" className="w-full">
                        <SelectValue placeholder="Select source account" />
                      </SelectTrigger>
                      <SelectContent>
                        {activeAccounts.map((acc) => (
                          <SelectItem key={acc.id} value={acc.id}>
                            {acc.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="transferTarget" required>
                      To Account
                    </RequiredLabel>
                    <Select
                      value={activeTransferTargetId}
                      onValueChange={setTransferTargetAccountId}
                    >
                      <SelectTrigger id="transferTarget" className="w-full">
                        <SelectValue placeholder="Select target account" />
                      </SelectTrigger>
                      <SelectContent>
                        {activeAccounts
                          .filter((acc) => acc.id !== activeTransferSourceId)
                          .map((acc) => (
                            <SelectItem key={acc.id} value={acc.id}>
                              {acc.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="transferAmount" required>
                      Amount (Ks)
                    </RequiredLabel>
                    <Input
                      id="transferAmount"
                      type="number"
                      min="1"
                      placeholder="0"
                      value={transferAmount}
                      onChange={(e) => setTransferAmount(e.target.value)}
                      className="text-right tabular-nums"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <RequiredLabel htmlFor="transferFeeType">
                        Fee Type
                      </RequiredLabel>
                      <Select
                        value={transferFeeType}
                        onValueChange={(val: "none" | "percent" | "fixed") => {
                          setTransferFeeType(val);
                          setTransferFeeRate("0");
                        }}
                      >
                        <SelectTrigger id="transferFeeType" className="w-full">
                          <SelectValue placeholder="Fee type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No Fee</SelectItem>
                          <SelectItem value="percent">Percent (%)</SelectItem>
                          <SelectItem value="fixed">Fixed (Ks)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <RequiredLabel htmlFor="transferFeeRate">
                        {transferFeeType === "percent"
                          ? "Rate (%)"
                          : "Fee (Ks)"}
                      </RequiredLabel>
                      <Input
                        id="transferFeeRate"
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={transferFeeType === "none"}
                        value={transferFeeRate}
                        onChange={(e) => setTransferFeeRate(e.target.value)}
                        className="text-right tabular-nums"
                      />
                    </div>
                  </div>

                  {transferFeeType !== "none" && (
                    <div className="bg-muted/40 px-3 py-2 rounded-md border border-border text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Amount</span>
                        <span className="tabular-nums font-medium">
                          Ks{" "}
                          {(parseFloat(transferAmount) || 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Fee</span>
                        <span className="tabular-nums font-medium text-destructive">
                          Ks {transferFeeAmount.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-border pt-1 text-[13px] font-semibold">
                        <span>Total Deducted</span>
                        <span className="tabular-nums">
                          Ks{" "}
                          {(
                            (parseFloat(transferAmount) || 0) +
                            transferFeeAmount
                          ).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="transferReason" required>
                      Reason
                    </RequiredLabel>
                    <Input
                      id="transferReason"
                      placeholder="Float rebalancing, settlement"
                      value={transferReason}
                      onChange={(e) => setTransferReason(e.target.value)}
                      required
                    />
                  </div>
                </form>
                <DialogFooter className="shrink-0 mx-0 mb-0 rounded-none border-t border-border bg-muted/30 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 flex-row justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setTransferDialogOpen(false)}
                    disabled={transferring}
                    className="flex-1 sm:flex-none h-10 sm:h-7"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    form="transfer-funds-form"
                    size="sm"
                    disabled={transferring}
                    className="flex-1 sm:flex-none h-10 sm:h-7"
                  >
                    {transferring ? "Transferring..." : "Confirm"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-3.5 w-3.5" />
                  New Account
                </Button>
              </DialogTrigger>
              <DialogContent
                aria-describedby={undefined}
                className="sm:max-w-[400px] p-0 gap-0 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]"
              >
                <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
                  <DialogTitle className="text-sm font-semibold">
                    New Account
                  </DialogTitle>
                </DialogHeader>
                <form
                  id="create-account-form"
                  onSubmit={handleCreateAccount}
                  className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-3.5"
                >
                  {createError && (
                    <Alert variant="destructive" className="py-2">
                      <AlertDescription className="text-xs">
                        {createError}
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="accName" required>
                      Account Name
                    </RequiredLabel>
                    <Input
                      id="accName"
                      placeholder="WavePay, CityCash"
                      value={newAccountName}
                      onChange={(e) => setNewAccountName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="accInitial" required>
                      Initial Balance (Ks)
                    </RequiredLabel>
                    <Input
                      id="accInitial"
                      type="number"
                      min="0"
                      placeholder="0"
                      value={newAccountInitialBalance}
                      onChange={(e) =>
                        setNewAccountInitialBalance(e.target.value)
                      }
                      className="text-right tabular-nums"
                      required
                    />
                  </div>
                </form>
                <DialogFooter className="shrink-0 mx-0 mb-0 rounded-none border-t border-border bg-muted/30 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 flex-row justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCreateDialogOpen(false)}
                    disabled={creating}
                    className="flex-1 sm:flex-none h-10 sm:h-7"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    form="create-account-form"
                    size="sm"
                    disabled={creating}
                    className="flex-1 sm:flex-none h-10 sm:h-7"
                  >
                    {creating ? "Creating..." : "Create Account"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Status Alerts */}
        {loadError !== null && (
          <DataErrorState
            error={loadError}
            context="accounts data"
            variant="banner"
            onRetry={handleRetryLoad}
            retrying={loadingAccounts || loadingFlows}
            onDismiss={() => setLoadError(null)}
          />
        )}

        {actionError !== null && (
          <DataErrorState
            error={actionError}
            context="account adjustment"
            variant="banner"
            onDismiss={() => setActionError(null)}
          />
        )}

        {/* Per-Account Balance Cards */}
        {!loadingAccounts && activeAccounts.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {activeAccounts.map((acc) => (
              <Card key={acc.id} className="border-border shadow-sm bg-card">
                <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0">
                  <div className="min-w-0">
                    <CardTitle className="text-sm font-semibold font-sans truncate capitalize">
                      {acc.name}
                    </CardTitle>
                    <p className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                      Initial Ks {acc.initialBalance.toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0 -mr-1 -mt-1">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => handleOpenEditAccount(acc)}
                      title="Edit account"
                      aria-label="Edit account"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      onClick={() => handleOpenCloseAccount(acc)}
                      title="Close account"
                      aria-label="Close account"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="text-xl font-bold font-sans tabular-nums text-foreground">
                    Ks {acc.currentBalance.toLocaleString()}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums pt-1 border-t border-border/60">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {loadingFlows
                        ? "—"
                        : `+${(cashInByAccount[acc.id] || 0).toLocaleString()}`}
                    </span>
                    <span className="text-rose-600 dark:text-rose-400">
                      {loadingFlows
                        ? "—"
                        : `-${(cashOutByAccount[acc.id] || 0).toLocaleString()}`}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Tabs for Accounts Table & Adjustment Log */}
        <Tabs defaultValue="accounts" className="w-full space-y-3">
          <TabsList>
            <TabsTrigger value="accounts" className="text-xs">
              Accounts Table
            </TabsTrigger>
            <TabsTrigger value="adjustments" className="text-xs">
              Adjustment Log ({adjustments.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="accounts" className="mt-0">
            <div className="rounded-lg border border-border bg-card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground">
                      Account
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-center w-[92px]">
                      Status
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right">
                      Initial Balance
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right">
                      Current Balance
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right">
                      Cash In
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right">
                      Cash Out
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right">
                      Net Flow
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground w-[110px]">
                      Created
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right w-[96px]">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingAccounts ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell
                        colSpan={9}
                        className="h-32 text-center text-xs text-muted-foreground"
                      >
                        <Loader2 className="h-4 w-4 animate-spin inline-block mr-2 align-middle" />
                        Loading accounts...
                      </TableCell>
                    </TableRow>
                  ) : loadError !== null && accounts.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={9} className="p-0">
                        <DataErrorState
                          error={loadError}
                          context="accounts"
                          variant="inline"
                          onRetry={handleRetryLoad}
                          retrying={loadingAccounts}
                        />
                      </TableCell>
                    </TableRow>
                  ) : accounts.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell
                        colSpan={9}
                        className="h-32 text-center text-xs text-muted-foreground"
                      >
                        No financial accounts configured.
                      </TableCell>
                    </TableRow>
                  ) : (
                    accounts.map((acc) => {
                      const growth = acc.currentBalance - acc.initialBalance;
                      const closed = isAccountClosed(acc);
                      return (
                        <TableRow
                          key={acc.id}
                          className={closed ? "opacity-70" : ""}
                        >
                          <TableCell className="px-3 py-2 text-[13px] font-medium capitalize">
                            <div>{acc.name}</div>
                            {closed && acc.closeReason && (
                              <div className="text-[11px] font-normal text-muted-foreground truncate max-w-[200px]">
                                {acc.closeReason}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-center">
                            <Badge
                              variant="outline"
                              className={
                                closed
                                  ? "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-border bg-muted text-muted-foreground"
                                  : "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              }
                            >
                              {closed ? "Closed" : "Active"}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-3 py-2 text-[13px] text-right tabular-nums text-muted-foreground">
                            Ks {acc.initialBalance.toLocaleString()}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-[13px] text-right tabular-nums font-medium text-foreground">
                            Ks {acc.currentBalance.toLocaleString()}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-[13px] text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                            Ks {(cashInByAccount[acc.id] || 0).toLocaleString()}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-[13px] text-right tabular-nums text-rose-600 dark:text-rose-400">
                            Ks {(cashOutByAccount[acc.id] || 0).toLocaleString()}
                          </TableCell>
                          <TableCell
                            className={`px-3 py-2 text-[13px] text-right tabular-nums font-medium ${
                              growth >= 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {growth >= 0 ? "+" : ""}Ks {growth.toLocaleString()}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-[13px] text-muted-foreground tabular-nums whitespace-nowrap">
                            {formatDate(acc.createdAt)}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-right">
                            <div className="flex justify-end items-center gap-0.5">
                              <Button
                                onClick={() => handleOpenEditAccount(acc)}
                                size="icon-sm"
                                variant="ghost"
                                className="text-muted-foreground hover:text-foreground"
                                title="Edit account"
                                aria-label="Edit account"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              {closed ? (
                                <Button
                                  onClick={() => triggerReopenAccount(acc)}
                                  size="icon-sm"
                                  variant="ghost"
                                  className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
                                  title="Reopen account"
                                  aria-label="Reopen account"
                                >
                                  <ArchiveRestore className="h-3.5 w-3.5" />
                                </Button>
                              ) : (
                                <Button
                                  onClick={() => handleOpenCloseAccount(acc)}
                                  size="icon-sm"
                                  variant="ghost"
                                  className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                  title="Close account"
                                  aria-label="Close account"
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="adjustments" className="mt-0">
            <div className="rounded-lg border border-border bg-card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground w-[148px]">
                      Date & Time
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground">
                      Account
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground w-[140px]">
                      Type
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground">
                      Reason
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground">
                      By
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right">
                      Amount
                    </TableHead>
                    <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right w-[80px]">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingAdjustments ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell
                        colSpan={7}
                        className="h-32 text-center text-xs text-muted-foreground"
                      >
                        <Loader2 className="h-4 w-4 animate-spin inline-block mr-2 align-middle" />
                        Loading adjustments...
                      </TableCell>
                    </TableRow>
                  ) : loadError !== null && adjustments.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={7} className="p-0">
                        <DataErrorState
                          error={loadError}
                          context="account adjustments"
                          variant="inline"
                          onRetry={handleRetryLoad}
                          retrying={loadingAdjustments}
                        />
                      </TableCell>
                    </TableRow>
                  ) : adjustments.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell
                        colSpan={7}
                        className="h-32 text-center text-xs text-muted-foreground"
                      >
                        No adjustments recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    adjustments.map((adj) => {
                      const badge = getAdjustmentBadge(adj.type);
                      const BadgeIcon = badge.icon;
                      return (
                        <TableRow key={adj.id}>
                          <TableCell className="px-3 py-2 text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                            {formatDateTime(adj.createdAt)}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-[13px] font-medium capitalize">
                            {adj.accountName}
                          </TableCell>
                          <TableCell className="px-3 py-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Badge
                                variant="outline"
                                className={badge.className}
                              >
                                {BadgeIcon && (
                                  <BadgeIcon className="h-3 w-3" />
                                )}
                                {badge.label}
                              </Badge>
                              {adj.isTransfer && (
                                <Badge
                                  variant="outline"
                                  className="rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-purple-500/20 bg-purple-500/10 text-purple-700 dark:text-purple-400"
                                >
                                  Transfer
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell
                            className="px-3 py-2 text-[13px] text-muted-foreground max-w-[240px] truncate"
                            title={adj.reason}
                          >
                            {adj.reason}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-xs text-muted-foreground truncate max-w-[160px]">
                            {adj.createdByEmail}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-[13px] font-medium text-right tabular-nums whitespace-nowrap">
                            Ks {adj.amount.toLocaleString()}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-right">
                            <div className="flex justify-end items-center gap-0.5">
                              <Button
                                onClick={() => handleOpenEditAdjustment(adj)}
                                size="icon-sm"
                                variant="ghost"
                                className="text-muted-foreground hover:text-foreground"
                                disabled={
                                  adj.isTransfer ||
                                  (adj.type as string) === "initial_balance"
                                }
                                title={
                                  adj.isTransfer
                                    ? "Transfers cannot be edited"
                                    : (adj.type as string) === "initial_balance"
                                      ? "Initial balance logs cannot be edited"
                                      : "Edit adjustment"
                                }
                                aria-label="Edit adjustment"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                onClick={() => triggerDeleteAdjustment(adj.id)}
                                size="icon-sm"
                                variant="ghost"
                                className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                title={
                                  adj.isTransfer
                                    ? "Delete transfer (revert both)"
                                    : "Delete adjustment"
                                }
                                aria-label="Delete adjustment"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Edit Account Dialog */}
      <Dialog open={editAccountOpen} onOpenChange={setEditAccountOpen}>
        <DialogContent
          aria-describedby={undefined}
          className="sm:max-w-[400px] p-0 gap-0 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]"
        >
          <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
            <DialogTitle className="text-sm font-semibold">
              Edit Account
            </DialogTitle>
          </DialogHeader>
          {editingAccount && (
            <>
              <form
                id="edit-account-form"
                onSubmit={handleUpdateAccount}
                className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-3.5"
              >
                {editAccountError && (
                  <Alert variant="destructive" className="py-2">
                    <AlertDescription className="text-xs">
                      {editAccountError}
                    </AlertDescription>
                  </Alert>
                )}
                <div className="space-y-1.5">
                  <RequiredLabel htmlFor="editAccName" required>
                    Account Name
                  </RequiredLabel>
                  <Input
                    id="editAccName"
                    value={editAccountName}
                    onChange={(e) => setEditAccountName(e.target.value)}
                    placeholder="WavePay, CityCash"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <RequiredLabel htmlFor="editAccInitial" required>
                    Initial Balance (Ks)
                  </RequiredLabel>
                  <Input
                    id="editAccInitial"
                    type="number"
                    min="0"
                    placeholder="0"
                    value={editAccountInitialBalance}
                    onChange={(e) =>
                      setEditAccountInitialBalance(e.target.value)
                    }
                    className="text-right tabular-nums"
                    required
                  />
                </div>
              </form>
              <DialogFooter className="shrink-0 mx-0 mb-0 rounded-none border-t border-border bg-muted/30 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 flex-row justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditAccountOpen(false)}
                  disabled={updatingAccount}
                  className="flex-1 sm:flex-none h-10 sm:h-7"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  form="edit-account-form"
                  size="sm"
                  disabled={updatingAccount}
                  className="flex-1 sm:flex-none h-10 sm:h-7"
                >
                  {updatingAccount ? "Saving..." : "Save Changes"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Adjustment Dialog */}
      <Dialog open={editAdjOpen} onOpenChange={setEditAdjOpen}>
        <DialogContent
          aria-describedby={undefined}
          className="sm:max-w-[440px] p-0 gap-0 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]"
        >
          <DialogHeader className="shrink-0 px-4 sm:px-5 py-4 pr-12 border-b border-border">
            <DialogTitle className="text-sm font-semibold">
              Edit Adjustment
            </DialogTitle>
          </DialogHeader>
          {editingAdj && (
            <>
              <form
                id="edit-adjustment-form"
                onSubmit={handleUpdateAdjustment}
                className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-3.5"
              >
                {editAdjError && (
                  <Alert variant="destructive" className="py-2">
                    <AlertDescription className="text-xs">
                      {editAdjError}
                    </AlertDescription>
                  </Alert>
                )}

                <div className="space-y-1.5">
                  <RequiredLabel htmlFor="editAdjAccount" required>
                    Account
                  </RequiredLabel>
                  <Select
                    value={editAdjAccountId}
                    onValueChange={setEditAdjAccountId}
                  >
                    <SelectTrigger id="editAdjAccount" className="w-full">
                      <SelectValue
                        placeholder={
                          editAdjAccountId &&
                          !activeAccounts.some((a) => a.id === editAdjAccountId)
                            ? "Closed account (preserved)"
                            : "Select account"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {activeAccounts.map((acc) => (
                        <SelectItem key={acc.id} value={acc.id}>
                          {acc.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="editAdjType" required>
                      Type
                    </RequiredLabel>
                    <Select
                      value={editAdjType}
                      onValueChange={(val: "in" | "out") => setEditAdjType(val)}
                    >
                      <SelectTrigger id="editAdjType" className="w-full">
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="in">Cash In (+)</SelectItem>
                        <SelectItem value="out">Cash Out (-)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <RequiredLabel htmlFor="editAdjAmount" required>
                      Amount (Ks)
                    </RequiredLabel>
                    <Input
                      id="editAdjAmount"
                      type="number"
                      min="1"
                      placeholder="0"
                      value={editAdjAmount}
                      onChange={(e) => setEditAdjAmount(e.target.value)}
                      className="text-right tabular-nums"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <RequiredLabel htmlFor="editAdjReason" required>
                    Reason
                  </RequiredLabel>
                  <Input
                    id="editAdjReason"
                    placeholder="Opening float, correction"
                    value={editAdjReason}
                    onChange={(e) => setEditAdjReason(e.target.value)}
                    required
                  />
                </div>
              </form>
              <DialogFooter className="shrink-0 mx-0 mb-0 rounded-none border-t border-border bg-muted/30 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 flex-row justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditAdjOpen(false)}
                  disabled={updatingAdj}
                  className="flex-1 sm:flex-none h-10 sm:h-7"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  form="edit-adjustment-form"
                  size="sm"
                  disabled={updatingAdj}
                  className="flex-1 sm:flex-none h-10 sm:h-7"
                >
                  {updatingAdj ? "Saving..." : "Save Changes"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Close Account Dialog */}
      {closeAccountOpen && accountToClose && (
        <CloseAccountDialog
          key={accountToClose.id}
          open={closeAccountOpen}
          onOpenChange={(open) => {
            setCloseAccountOpen(open);
            if (!open) setAccountToClose(null);
          }}
          account={accountToClose}
          activeAccounts={activeAccounts}
          isDefaultAccount={accountToClose.id === defaultAccountId}
          userId={profile?.uid || ""}
          userEmail={profile?.email || ""}
        />
      )}

      {/* Reopen Account Confirm Dialog */}
      <ConfirmDialog
        open={reopenConfirmOpen}
        onOpenChange={setReopenConfirmOpen}
        title="Reopen Account"
        description={`Reopen "${accountToReopen?.name || ""}"? It will become available again for sales, income, expenses, transfers, and adjustments.`}
        onConfirm={handleConfirmReopenAccount}
        loading={reopeningAccount}
      />

      {/* Delete Adjustment Confirm Dialog */}
      <ConfirmDialog
        open={deleteAdjConfirmOpen}
        onOpenChange={setDeleteAdjConfirmOpen}
        title={
          adjIdToDelete &&
          adjustments.find((a) => a.id === adjIdToDelete)?.isTransfer
            ? "Delete Transfer Record"
            : "Delete Account Adjustment"
        }
        description={deleteDescription}
        onConfirm={handleConfirmDeleteAdjustment}
        loading={deletingAdj}
      />
    </NavLayout>
  );
}
