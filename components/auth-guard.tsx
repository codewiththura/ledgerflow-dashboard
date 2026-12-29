"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { DataErrorState } from "@/components/data-error-state";
import { Button } from "@/components/ui/button";
import {
  PENDING_PATH,
  canAccessRoute,
  isApprovedUser,
  isPublicPath,
} from "@/lib/permissions";

export const AuthGuard = ({ children }: { children: React.ReactNode }) => {
  const { user, profile, loading, profileError, refreshProfile, logout } =
    useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [retryingProfile, setRetryingProfile] = useState(false);

  useEffect(() => {
    if (loading) return;

    const publicRoute = isPublicPath(pathname);

    if (!user) {
      if (!publicRoute) {
        router.replace("/login");
      }
      return;
    }

    if (!profile) {
      // Profile is loading or being bootstrapped
      return;
    }

    if (!isApprovedUser(profile)) {
      if (pathname !== PENDING_PATH) {
        router.replace(PENDING_PATH);
      }
      return;
    }

    if (pathname === PENDING_PATH || publicRoute) {
      router.replace("/dashboard");
      return;
    }

    if (!canAccessRoute(pathname, profile.role)) {
      router.replace("/dashboard");
    }
  }, [user, profile, loading, pathname, router]);

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-2">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground font-sans">Loading</p>
        </div>
      </div>
    );
  }

  const publicRoute = isPublicPath(pathname);

  if (!user) {
    return publicRoute ? <>{children}</> : null;
  }

  if (!profile) {
    if (profileError !== null) {
      const handleRetry = async () => {
        setRetryingProfile(true);
        try {
          await refreshProfile();
        } catch {
          // Error is already surfaced via profileError in AuthContext
        } finally {
          setRetryingProfile(false);
        }
      };

      return (
        <div className="flex min-h-screen w-screen items-center justify-center bg-background p-4">
          <div className="w-full max-w-md rounded-lg border border-border bg-card shadow-sm p-2 space-y-3">
            <DataErrorState
              error={profileError}
              context="your account"
              variant="inline"
              onRetry={() => void handleRetry()}
              retrying={retryingProfile}
            />
            <div className="flex justify-center pb-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void logout()}
              >
                Log Out
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-2">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground font-sans">
            Loading account
          </p>
        </div>
      </div>
    );
  }

  if (!isApprovedUser(profile)) {
    return pathname === PENDING_PATH ? <>{children}</> : null;
  }

  if (!canAccessRoute(pathname, profile.role)) {
    return null;
  }

  if (pathname === PENDING_PATH || publicRoute) {
    return null;
  }

  return <>{children}</>;
};
