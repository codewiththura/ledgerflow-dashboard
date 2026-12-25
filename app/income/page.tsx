"use client";

import React, { useCallback, useMemo, useState } from "react";
import { collection, orderBy, query, where } from "firebase/firestore";
import { Banknote, Edit, FileText, Plus, Trash2, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { IncomeFormDialog } from "@/components/income/income-form-dialog";
import { LoadingSpinner } from "@/components/loading-spinner";
import { NavLayout } from "@/components/nav-layout";
import { PaginationControls } from "@/components/pagination-controls";
import { useAuth } from "@/context/auth-context";
import { useAccounts } from "@/hooks/use-accounts";
import { useFirestorePagination } from "@/hooks/use-firestore-pagination";
import { db } from "@/lib/firebase";
import { formatCurrency } from "@/lib/format";
import { canManageIncome } from "@/lib/income-utils";
import { deleteIncomeTransaction } from "@/services/incomes.service";
import type { Income } from "@/types/transaction";

export default function IncomePage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const userId = profile?.uid || "";
  const userEmail = profile?.email || "";
  const isAuthorized = canManageIncome(profile?.role);

  const { accounts } = useAccounts(Boolean(profile));

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [incomeToDelete, setIncomeToDelete] = useState<Income | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const createIncomesQuery = useCallback(() => {
    if (!profile || profile.role === "admin") {
      return query(collection(db, "incomes"), orderBy("date", "desc"));
    }
    return query(
      collection(db, "incomes"),
      where("shared", "==", true),
      orderBy("date", "desc")
    );
  }, [profile]);

  const {
    items: incomes,
    loading,
    page,
    pageSize,
    setPageSize,
    totalCount,
    hasMore,
    nextPage,
    prevPage,
    refresh,
  } = useFirestorePagination<Income>(
    createIncomesQuery,
    10,
    [profile?.role],
    Boolean(profile)
  );

  const filteredIncomes = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return incomes.filter((item) => {
      const matchesSearch =
        q === "" ||
        item.title.toLowerCase().includes(q) ||
        (item.accountName || "").toLowerCase().includes(q) ||
        (item.note || "").toLowerCase().includes(q);
      const matchesType =
        typeFilter === "all" || (item.incomeType || "business") === typeFilter;
      return matchesSearch && matchesType;
    });
  }, [incomes, searchQuery, typeFilter]);

  const totalCustomIncomeAmount = useMemo(
    () => incomes.reduce((sum, item) => sum + (item.amount || 0), 0),
    [incomes]
  );

  const handleConfirmDelete = async () => {
    if (!incomeToDelete) return;
    setDeleting(true);
    try {
      await deleteIncomeTransaction(incomeToDelete.id, incomeToDelete);
      setDeleteConfirmOpen(false);
      setIncomeToDelete(null);
      await refresh();
    } catch (err) {
      console.error("Error deleting custom income:", err);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <NavLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold font-sans tracking-tight">
                Income List
              </h2>
              <Badge variant="secondary" className="font-sans text-xs">
                {totalCount} Total
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground font-sans">
              Record miscellaneous revenue, capital inflow, and custom earnings
              with automatic account updates.
            </p>
          </div>

          <Button
            onClick={() => setCreateDialogOpen(true)}
            className="flex items-center gap-2"
          >
            <Plus className="h-4 w-4" /> Add Income
          </Button>
        </div>

        {/* Overview Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="border-border shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium font-sans">
                Logged Income
              </CardTitle>
              <Banknote className="h-4 w-4 text-emerald-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-sans text-foreground">
                {formatCurrency(totalCustomIncomeAmount)}
              </div>
              <p className="text-xs text-muted-foreground font-sans mt-1">
                Sum of current page entries
              </p>
            </CardContent>
          </Card>

          <Card className="border-border shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium font-sans">
                Total Transactions
              </CardTitle>
              <FileText className="h-4 w-4 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-sans text-foreground">
                {totalCount}
              </div>
              <p className="text-xs text-muted-foreground font-sans mt-1">
                Total custom income records
              </p>
            </CardContent>
          </Card>

          <Card className="border-border shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium font-sans">
                Active Accounts
              </CardTitle>
              <Wallet className="h-4 w-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-sans text-foreground">
                {accounts.length}
              </div>
              <p className="text-xs text-muted-foreground font-sans mt-1">
                Configured payment accounts
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-card p-3 rounded-lg border border-border">
          <div className="flex-1 max-w-sm">
            <Input
              placeholder="Search income by title, account, or note..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 text-xs font-sans"
            />
          </div>

          <div className="flex items-center gap-2">
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-[140px] h-9 text-xs">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                <SelectItem value="business">Business</SelectItem>
                <SelectItem value="personal">Personal</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Table */}
        <Card className="border border-border shadow-sm p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[120px]">Date</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Amount (Ks)</TableHead>
                  <TableHead>Note</TableHead>
                  {isAdmin && <TableHead>Visibility</TableHead>}
                  <TableHead className="text-right w-[100px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={isAdmin ? 8 : 7} className="text-center py-10">
                      <LoadingSpinner size="sm" className="py-0" />
                    </TableCell>
                  </TableRow>
                ) : filteredIncomes.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={isAdmin ? 8 : 7}
                      className="text-center py-12 text-muted-foreground font-sans italic"
                    >
                      No custom income records found. Click &quot;Add Income&quot;
                      to log your first entry.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredIncomes.map((item) => (
                    <TableRow key={item.id} className="hover:bg-muted/40 font-sans">
                      <TableCell className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                        {item.date}
                      </TableCell>
                      <TableCell className="font-semibold text-foreground">
                        {item.title}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs font-normal capitalize">
                          {item.accountName || "Account"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="capitalize text-xs text-muted-foreground">
                          {item.incomeType || "business"}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        +{formatCurrency(item.amount)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                        {item.note || "-"}
                      </TableCell>
                      {isAdmin && (
                        <TableCell>
                          <Badge
                            variant={item.shared ? "default" : "secondary"}
                            className="text-[10px] uppercase font-semibold"
                          >
                            {item.shared ? "Shared" : "Only Me"}
                          </Badge>
                        </TableCell>
                      )}
                      <TableCell className="text-right whitespace-nowrap">
                        {isAuthorized && (
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setEditingIncome(item);
                                setEditDialogOpen(true);
                              }}
                              className="h-8 w-8 text-muted-foreground hover:text-foreground"
                              title="Edit Income"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setIncomeToDelete(item);
                                setDeleteConfirmOpen(true);
                              }}
                              className="h-8 w-8 text-destructive hover:bg-destructive/10"
                              title="Delete Income"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="p-3 border-t border-border">
            <PaginationControls
              page={page}
              pageSize={pageSize}
              totalCount={totalCount}
              onPageSizeChange={setPageSize}
              onPrevPage={prevPage}
              onNextPage={nextPage}
              hasMore={hasMore}
              loading={loading}
            />
          </div>
        </Card>
      </div>

      <IncomeFormDialog
        mode="create"
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        accounts={accounts}
        isAdmin={isAdmin}
        userId={userId}
        userEmail={userEmail}
        onSaved={refresh}
      />

      <IncomeFormDialog
        mode="edit"
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        income={editingIncome}
        accounts={accounts}
        isAdmin={isAdmin}
        userId={userId}
        userEmail={userEmail}
        onSaved={refresh}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete Custom Income"
        description={`Are you sure you want to delete "${incomeToDelete?.title}" (${formatCurrency(incomeToDelete?.amount || 0)})? This amount will be subtracted from ${incomeToDelete?.accountName || "the account"} balance.`}
        confirmText="Delete"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </NavLayout>
  );
}
