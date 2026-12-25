"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { collection, orderBy, query } from "firebase/firestore";
import {
  ArrowRightLeft,
  Plus,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AccountCardsGrid } from "@/components/accounts/account-cards-grid";
import { AccountFormDialog } from "@/components/accounts/account-form-dialog";
import { AccountMetricsGrid } from "@/components/accounts/account-metrics-grid";
import { AccountsTable } from "@/components/accounts/accounts-table";
import { AdjustBalanceDialog } from "@/components/accounts/adjust-balance-dialog";
import { AdjustmentsTable } from "@/components/accounts/adjustments-table";
import { TransferFundsDialog } from "@/components/accounts/transfer-funds-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LoadingSpinner } from "@/components/loading-spinner";
import { NavLayout } from "@/components/nav-layout";
import { useAuth } from "@/context/auth-context";
import { useAccounts } from "@/hooks/use-accounts";
import { useFirestoreCollection } from "@/hooks/use-firestore-collection";
import { computeAccountCashFlows } from "@/lib/accounts-utils";
import { db } from "@/lib/firebase";
import { getErrorMessage } from "@/lib/format";
import {
  deleteAdjustmentTransaction,
  initializeDefaultAccounts,
  recalculateAccountBalances,
} from "@/services/accounts.service";
import type { Account, AccountAdjustment } from "@/types/account";
import type { Expense, Income, Sale } from "@/types/transaction";

export default function AccountsPage() {
  const { profile } = useAuth();
  const router = useRouter();
  const isAdmin = profile?.role === "admin";
  const userId = profile?.uid || "";
  const userEmail = profile?.email || "";

  useEffect(() => {
    if (profile && profile.role !== "admin") {
      router.replace("/dashboard");
    }
  }, [profile, router]);

  useEffect(() => {
    if (profile?.uid && isAdmin) {
      initializeDefaultAccounts(profile.uid);
    }
  }, [profile?.uid, isAdmin]);

  // Real-time subscriptions (only run when admin)
  const { accounts, loading: loadingAccounts } = useAccounts(isAdmin);

  const adjustmentsQuery = useMemo(
    () =>
      isAdmin
        ? query(
            collection(db, "account_adjustments"),
            orderBy("createdAt", "desc")
          )
        : null,
    [isAdmin]
  );
  const { items: adjustments, loading: loadingAdjustments } =
    useFirestoreCollection<AccountAdjustment>(adjustmentsQuery);

  const expensesQuery = useMemo(
    () => (isAdmin ? query(collection(db, "expenses")) : null),
    [isAdmin]
  );
  const { items: expenses } = useFirestoreCollection<Expense>(expensesQuery);

  const incomesQuery = useMemo(
    () => (isAdmin ? query(collection(db, "incomes")) : null),
    [isAdmin]
  );
  const { items: incomes } = useFirestoreCollection<Income>(incomesQuery);

  const salesQuery = useMemo(
    () => (isAdmin ? query(collection(db, "sales")) : null),
    [isAdmin]
  );
  const { items: sales } = useFirestoreCollection<Sale>(salesQuery);

  // Dialog states
  const [createAccountOpen, setCreateAccountOpen] = useState(false);
  const [editAccountOpen, setEditAccountOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [editAdjOpen, setEditAdjOpen] = useState(false);
  const [editingAdj, setEditingAdj] = useState<AccountAdjustment | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);

  const [deleteAdjConfirmOpen, setDeleteAdjConfirmOpen] = useState(false);
  const [adjIdToDelete, setAdjIdToDelete] = useState<string | null>(null);
  const [deletingAdj, setDeletingAdj] = useState(false);

  // Syncing state
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncSuccess, setSyncSuccess] = useState(false);

  // Single-pass aggregated cash flows
  const cashFlowSummary = useMemo(
    () =>
      computeAccountCashFlows({
        accounts,
        sales,
        incomes,
        expenses,
        adjustments,
      }),
    [accounts, sales, incomes, expenses, adjustments]
  );

  const adjToDelete = useMemo(
    () => adjustments.find((a) => a.id === adjIdToDelete) || null,
    [adjustments, adjIdToDelete]
  );

  const deleteDescription = adjToDelete?.isTransfer
    ? "Are you sure you want to permanently delete this transfer? BOTH matching transfer log entries will be deleted, and both account balances will be reverted to reflect this deletion."
    : "Are you sure you want to permanently delete this balance adjustment? The account balance will be reverted to reflect this deletion.";

  const handleConfirmDeleteAdjustment = async () => {
    if (!adjToDelete) return;
    setDeletingAdj(true);
    try {
      await deleteAdjustmentTransaction(adjToDelete.id, adjToDelete);
      setDeleteAdjConfirmOpen(false);
      setAdjIdToDelete(null);
    } catch (err) {
      console.error("Error deleting adjustment:", err);
    } finally {
      setDeletingAdj(false);
    }
  };

  const handleSyncBalances = async () => {
    setSyncError(null);
    setSyncSuccess(false);
    setSyncing(true);
    try {
      await recalculateAccountBalances();
      setSyncSuccess(true);
      setTimeout(() => setSyncSuccess(false), 4000);
    } catch (err) {
      console.error(err);
      setSyncError(getErrorMessage(err, "Failed to recalculate balances."));
    } finally {
      setSyncing(false);
    }
  };

  if (profile && !isAdmin) {
    return (
      <NavLayout>
        <div className="flex flex-col items-center justify-center py-24 text-center space-y-3 font-sans">
          <ShieldAlert className="h-12 w-12 text-destructive" />
          <h2 className="text-lg font-bold">Access Denied</h2>
          <p className="text-sm text-muted-foreground max-w-md">
            Only administrators are authorized to view the accounts dashboard
            page.
          </p>
        </div>
      </NavLayout>
    );
  }

  return (
    <NavLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold font-sans tracking-tight">
              Financial Accounts
            </h2>
            <p className="text-sm text-muted-foreground font-sans">
              Manage accounts, view dynamic balances, and adjust ledger floats.
            </p>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={handleSyncBalances}
                disabled={syncing}
                className="hidden md:flex md:items-center md:gap-2"
              >
                <RefreshCw
                  className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`}
                />
                {syncing ? "Syncing..." : "Sync Balances"}
              </Button>
              <Button
                variant="outline"
                className="flex items-center gap-2"
                onClick={() => setAdjustOpen(true)}
              >
                <TrendingUp className="h-4 w-4" /> Adjust Balance
              </Button>
              <Button
                variant="outline"
                className="flex items-center gap-2"
                onClick={() => setTransferOpen(true)}
              >
                <ArrowRightLeft className="h-4 w-4" /> Transfer Funds
              </Button>
              <Button
                className="flex items-center gap-2"
                onClick={() => setCreateAccountOpen(true)}
              >
                <Plus className="h-4 w-4" /> Add Account
              </Button>
            </div>
          )}
        </div>

        {syncSuccess && (
          <Alert className="bg-emerald-500/10 text-emerald-600 border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30 font-sans">
            <AlertTitle className="text-xs font-semibold">Success</AlertTitle>
            <AlertDescription className="text-xs">
              All account balances successfully recalculated and synchronized
              with historical sales.
            </AlertDescription>
          </Alert>
        )}

        {syncError && (
          <Alert variant="destructive" className="font-sans">
            <AlertTitle className="text-xs font-semibold">
              Error Syncing Balances
            </AlertTitle>
            <AlertDescription className="text-xs">{syncError}</AlertDescription>
          </Alert>
        )}

        <AccountMetricsGrid
          totalCash={cashFlowSummary.totalCash}
          totalInitialCash={cashFlowSummary.totalInitialCash}
          totalExpensesFromAccounts={cashFlowSummary.totalExpensesFromAccounts}
          netCashFlow={cashFlowSummary.netCashFlow}
        />

        {loadingAccounts ? (
          <LoadingSpinner />
        ) : (
          <AccountCardsGrid
            accounts={accounts}
            cashInByAccount={cashFlowSummary.cashInByAccount}
            cashOutByAccount={cashFlowSummary.cashOutByAccount}
            isAdmin={isAdmin}
            onEditAccount={(acc) => {
              setEditingAccount(acc);
              setEditAccountOpen(true);
            }}
          />
        )}

        <Tabs defaultValue="accounts" className="w-full">
          <TabsList>
            <TabsTrigger value="accounts">Accounts Table</TabsTrigger>
            <TabsTrigger value="adjustments">
              Adjustment Log History
            </TabsTrigger>
          </TabsList>

          <TabsContent value="accounts" className="mt-4 pt-1">
            <AccountsTable
              accounts={accounts}
              loading={loadingAccounts}
              cashInByAccount={cashFlowSummary.cashInByAccount}
              cashOutByAccount={cashFlowSummary.cashOutByAccount}
            />
          </TabsContent>

          <TabsContent value="adjustments" className="mt-4 pt-1">
            <AdjustmentsTable
              adjustments={adjustments}
              loading={loadingAdjustments}
              onEdit={(adj) => {
                setEditingAdj(adj);
                setEditAdjOpen(true);
              }}
              onDelete={(id) => {
                setAdjIdToDelete(id);
                setDeleteAdjConfirmOpen(true);
              }}
            />
          </TabsContent>
        </Tabs>
      </div>

      <AccountFormDialog
        mode="create"
        open={createAccountOpen}
        onOpenChange={setCreateAccountOpen}
        userId={userId}
        userEmail={userEmail}
      />

      <AccountFormDialog
        mode="edit"
        open={editAccountOpen}
        onOpenChange={setEditAccountOpen}
        account={editingAccount}
        userId={userId}
        userEmail={userEmail}
      />

      <AdjustBalanceDialog
        mode="create"
        open={adjustOpen}
        onOpenChange={setAdjustOpen}
        accounts={accounts}
        userId={userId}
        userEmail={userEmail}
      />

      <AdjustBalanceDialog
        mode="edit"
        open={editAdjOpen}
        onOpenChange={setEditAdjOpen}
        accounts={accounts}
        adjustment={editingAdj}
        userId={userId}
        userEmail={userEmail}
      />

      <TransferFundsDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        accounts={accounts}
        userId={userId}
        userEmail={userEmail}
      />

      <ConfirmDialog
        open={deleteAdjConfirmOpen}
        onOpenChange={setDeleteAdjConfirmOpen}
        title={
          adjToDelete?.isTransfer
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
