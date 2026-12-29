"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/auth-context";
import { getActionErrorMessage } from "@/lib/firestore-error";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export default function PendingApprovalPage() {
  const { user, logout, refreshProfile } = useAuth();
  const [checking, setChecking] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCheckStatus = async () => {
    setError(null);
    setChecking(true);
    try {
      await refreshProfile();
    } catch (err) {
      setError(
        getActionErrorMessage(err, "Unable to refresh status. Please try again.")
      );
    } finally {
      setChecking(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-12 sm:px-6 lg:px-8">
      <Card className="w-full max-w-md shadow-lg border border-border text-center">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold tracking-tight">Approval Pending</CardTitle>
          <CardDescription>
            Your account is waiting for administrative approval.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 font-sans text-sm text-muted-foreground">
          {error && (
            <Alert variant="destructive" className="text-left py-2">
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}
          <p>
            Your email is: <strong className="text-foreground">{user?.email}</strong>
          </p>
          <p>
            An administrator must approve your moderator account before you can access the dashboard.
          </p>
        </CardContent>
        <CardFooter className="flex flex-col sm:flex-row gap-2 justify-center">
          <Button onClick={() => void handleCheckStatus()} disabled={checking || loggingOut} variant="outline" className="w-full sm:w-auto">
            {checking ? "Checking..." : "Refresh Status"}
          </Button>
          <Button onClick={() => void handleLogout()} disabled={checking || loggingOut} variant="destructive" className="w-full sm:w-auto">
            {loggingOut ? "Logging out..." : "Log Out"}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
