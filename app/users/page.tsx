"use client";

import React, { useMemo, useState } from "react";
import { collection, orderBy, query } from "firebase/firestore";
import { Check, ShieldAlert, Trash2, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LoadingSpinner } from "@/components/loading-spinner";
import { NavLayout } from "@/components/nav-layout";
import { useAuth } from "@/context/auth-context";
import { useFirestoreCollection } from "@/hooks/use-firestore-collection";
import { db } from "@/lib/firebase";
import { getErrorMessage } from "@/lib/format";
import {
  deleteUserProfile,
  updateUserApproval,
  updateUserRole,
} from "@/services/users.service";
import type { UserProfile } from "@/types/auth";

export default function UsersAdminPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";

  const [actionError, setActionError] = useState<string | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  const usersQuery = useMemo(
    () =>
      isAdmin
        ? query(collection(db, "users"), orderBy("createdAt", "desc"))
        : null,
    [isAdmin]
  );

  const { items: users, loading } = useFirestoreCollection<UserProfile>(
    usersQuery,
    "uid"
  );

  const handleToggleApproval = async (user: UserProfile) => {
    setActionError(null);
    if (user.uid === profile?.uid) {
      setActionError("You cannot revoke approval for your own account.");
      return;
    }

    try {
      await updateUserApproval(user.uid, !user.approved);
    } catch (err) {
      console.error("Error toggling user approval:", err);
      setActionError(getErrorMessage(err, "Failed to update user approval."));
    }
  };

  const handleToggleRole = async (user: UserProfile) => {
    setActionError(null);
    if (user.uid === profile?.uid) {
      setActionError("You cannot change your own role.");
      return;
    }

    const nextRole = user.role === "admin" ? "moderator" : "admin";
    try {
      await updateUserRole(user.uid, nextRole);
    } catch (err) {
      console.error("Error changing user role:", err);
      setActionError(getErrorMessage(err, "Failed to update user role."));
    }
  };

  const handleConfirmDelete = async () => {
    if (!userToDelete) return;
    setActionError(null);
    setDeleting(true);
    try {
      await deleteUserProfile(userToDelete.uid);
      setUserToDelete(null);
    } catch (err) {
      console.error("Error deleting user document:", err);
      setActionError(getErrorMessage(err, "Failed to delete user profile."));
    } finally {
      setDeleting(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <div className="text-center space-y-2">
          <ShieldAlert className="h-12 w-12 text-destructive mx-auto" />
          <h2 className="text-lg font-bold">Access Denied</h2>
          <p className="text-sm text-muted-foreground font-sans">
            Only administrators are authorized to view this page.
          </p>
        </div>
      </div>
    );
  }

  return (
    <NavLayout>
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold font-sans tracking-tight">
            User Accounts
          </h2>
          <p className="text-sm text-muted-foreground font-sans">
            Review and approve moderator accounts, configure roles.
          </p>
        </div>

        {actionError && (
          <Alert variant="destructive">
            <AlertDescription>{actionError}</AlertDescription>
          </Alert>
        )}

        <Card className="border border-border shadow-sm">
          <CardHeader className="p-4 sm:p-6 border-b border-border">
            <CardTitle className="text-md font-bold font-sans">
              Registered Users
            </CardTitle>
            <CardDescription className="text-xs font-sans">
              Control which accounts have permission to login and see data.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {loading ? (
              <LoadingSpinner />
            ) : users.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground font-sans text-sm">
                No user records found.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead>Joined Date</TableHead>
                    <TableHead className="text-center">Role</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.uid}>
                      <TableCell className="font-medium">{u.email}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {u.createdAt
                          ? new Date(u.createdAt).toLocaleDateString()
                          : "-"}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className="capitalize font-sans font-normal"
                        >
                          {u.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        {u.approved ? (
                          <Badge className="bg-green-100 hover:bg-green-100 text-green-800 dark:bg-green-950/30 dark:text-green-400 border-none font-sans font-normal">
                            Approved
                          </Badge>
                        ) : (
                          <Badge className="bg-yellow-100 hover:bg-yellow-100 text-yellow-800 dark:bg-yellow-950/30 dark:text-yellow-400 border-none font-sans font-normal">
                            Pending
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            onClick={() => handleToggleApproval(u)}
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs font-sans"
                            disabled={u.uid === profile?.uid}
                          >
                            {u.approved ? (
                              <span className="flex items-center gap-1 text-yellow-600">
                                <X className="h-3 w-3" /> Revoke
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-green-600">
                                <Check className="h-3 w-3" /> Approve
                              </span>
                            )}
                          </Button>
                          <Button
                            onClick={() => handleToggleRole(u)}
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs font-sans"
                            disabled={u.uid === profile?.uid}
                          >
                            Change Role
                          </Button>
                          <Button
                            onClick={() => setUserToDelete(u)}
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 text-destructive border-destructive/20 hover:bg-destructive/10"
                            disabled={u.uid === profile?.uid}
                            title="Delete User Profile"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(userToDelete)}
        onOpenChange={(open) => {
          if (!open) setUserToDelete(null);
        }}
        title="Delete User Profile"
        description={`Are you sure you want to delete ${userToDelete?.email}? This will only delete their database profile, not their login auth credentials.`}
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </NavLayout>
  );
}
