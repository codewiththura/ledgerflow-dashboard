"use client";

import React, { useEffect, useState } from "react";
import {
  collection,
  onSnapshot,
  query,
  doc,
  updateDoc,
  orderBy,
  deleteDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth, type UserProfile } from "@/context/auth-context";
import { useSettings } from "@/context/settings-context";
import { canManageUsers } from "@/lib/permissions";
import { NavLayout } from "@/components/nav-layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DataErrorState } from "@/components/data-error-state";
import { Check, Loader2, ShieldAlert, Trash2, X } from "lucide-react";

export default function UsersAdminPage() {
  const { profile } = useAuth();
  const { formatDate } = useSettings();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [retryKey, setRetryKey] = useState(0);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!canManageUsers(profile?.role)) return;

    const usersQuery = query(
      collection(db, "users"),
      orderBy("createdAt", "desc")
    );
    const unsubscribe = onSnapshot(
      usersQuery,
      (snapshot) => {
        const items: UserProfile[] = [];
        snapshot.forEach((d) => {
          items.push({ uid: d.id, ...d.data() } as UserProfile);
        });
        setUsers(items);
        setLoadError(null);
        setLoading(false);
      },
      (error) => {
        console.warn("Users admin query error:", error);
        setLoadError(error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [profile, retryKey]);

  const handleRetryLoad = () => {
    setLoadError(null);
    setLoading(true);
    setRetryKey((k) => k + 1);
  };

  const handleToggleApproval = async (user: UserProfile) => {
    if (user.uid === profile?.uid || busyUserId) return;
    setActionError(null);
    setBusyUserId(user.uid);
    try {
      await updateDoc(doc(db, "users", user.uid), {
        approved: !user.approved,
      });
    } catch (err) {
      console.warn("Error toggling user approval:", err);
      setActionError(err);
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleRole = async (user: UserProfile) => {
    if (user.uid === profile?.uid || busyUserId) return;
    const nextRole = user.role === "admin" ? "moderator" : "admin";
    setActionError(null);
    setBusyUserId(user.uid);
    try {
      await updateDoc(doc(db, "users", user.uid), {
        role: nextRole,
      });
    } catch (err) {
      console.warn("Error changing user role:", err);
      setActionError(err);
    } finally {
      setBusyUserId(null);
    }
  };

  const triggerDelete = (user: UserProfile) => {
    if (user.uid === profile?.uid) return;
    setUserToDelete(user);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!userToDelete) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteDoc(doc(db, "users", userToDelete.uid));
      setDeleteConfirmOpen(false);
      setUserToDelete(null);
    } catch (err) {
      console.warn("Error deleting user document:", err);
      setActionError(err);
      setDeleteConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  if (!canManageUsers(profile?.role)) {
    return (
      <NavLayout>
        <div className="flex flex-col items-center justify-center py-24 text-center space-y-3 font-sans">
          <ShieldAlert className="h-10 w-10 text-destructive" />
          <h2 className="text-base font-semibold">Access Denied</h2>
          <p className="text-xs text-muted-foreground max-w-md">
            Only administrators are authorized to view this page.
          </p>
        </div>
      </NavLayout>
    );
  }

  return (
    <NavLayout>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground tabular-nums">
            {users.length} {users.length === 1 ? "user" : "users"}
          </div>
        </div>

        {actionError !== null && (
          <DataErrorState
            error={actionError}
            context="user account"
            variant="banner"
            onDismiss={() => setActionError(null)}
          />
        )}

        <div className="rounded-lg border border-border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground">
                  Email
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground w-[140px]">
                  Joined
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-center w-[110px]">
                  Role
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-center w-[110px]">
                  Status
                </TableHead>
                <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground text-right w-[220px]">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={5}
                    className="h-32 text-center text-xs text-muted-foreground"
                  >
                    <Loader2 className="h-4 w-4 animate-spin inline-block mr-2 align-middle" />
                    Loading users...
                  </TableCell>
                </TableRow>
              ) : loadError !== null ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={5} className="p-0">
                    <DataErrorState
                      error={loadError}
                      context="users"
                      variant="inline"
                      onRetry={handleRetryLoad}
                      retrying={loading}
                    />
                  </TableCell>
                </TableRow>
              ) : users.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={5}
                    className="h-32 text-center text-xs text-muted-foreground"
                  >
                    No user records found.
                  </TableCell>
                </TableRow>
              ) : (
                users.map((u) => {
                  const isSelf = u.uid === profile?.uid;
                  const isBusy = busyUserId === u.uid;
                  return (
                    <TableRow key={u.uid}>
                      <TableCell className="px-3 py-2 text-[13px] font-medium">
                        <span>{u.email}</span>
                        {isSelf && (
                          <span className="ml-2 text-[11px] text-muted-foreground font-normal">
                            (You)
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-[13px] text-muted-foreground tabular-nums whitespace-nowrap">
                        {formatDate(u.createdAt)}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-center">
                        <Badge
                          variant="outline"
                          className={
                            u.role === "admin"
                              ? "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400 capitalize"
                              : "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium text-muted-foreground capitalize"
                          }
                        >
                          {u.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3 py-2 text-center">
                        <Badge
                          variant="outline"
                          className={
                            u.approved
                              ? "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : "rounded-md px-1.5 py-0 h-5 text-[11px] font-medium border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                          }
                        >
                          {u.approved ? "Approved" : "Pending"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right">
                        <div className="flex justify-end items-center gap-1">
                          <Button
                            onClick={() => void handleToggleApproval(u)}
                            variant="outline"
                            size="xs"
                            disabled={isSelf || isBusy}
                            className={
                              u.approved
                                ? "text-amber-700 dark:text-amber-400 hover:bg-amber-500/10"
                                : "text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
                            }
                          >
                            {isBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : u.approved ? (
                              <>
                                <X className="h-3 w-3" />
                                Revoke
                              </>
                            ) : (
                              <>
                                <Check className="h-3 w-3" />
                                Approve
                              </>
                            )}
                          </Button>
                          <Button
                            onClick={() => void handleToggleRole(u)}
                            variant="outline"
                            size="xs"
                            disabled={isSelf || isBusy}
                          >
                            {u.role === "admin" ? "Make Mod" : "Make Admin"}
                          </Button>
                          <Button
                            onClick={() => triggerDelete(u)}
                            variant="ghost"
                            size="icon-sm"
                            disabled={isSelf || isBusy}
                            className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            title="Delete user profile"
                            aria-label="Delete user profile"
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
      </div>

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete User Profile"
        description={`Are you sure you want to delete ${userToDelete?.email || "this user"}? This removes only their database profile, not their login credentials.`}
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </NavLayout>
  );
}
