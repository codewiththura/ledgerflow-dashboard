"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { LoadingSpinner } from "@/components/loading-spinner";

const PUBLIC_PATHS = ["/login", "/signup"];

export const AuthGuard = ({ children }: { children: React.ReactNode }) => {
  const { user, profile, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const isPublicPath = PUBLIC_PATHS.includes(pathname);

  useEffect(() => {
    if (loading) return;

    if (!user) {
      if (!isPublicPath) {
        router.replace("/login");
      }
      return;
    }

    if (!profile) return;

    if (!profile.approved) {
      if (pathname !== "/pending") {
        router.replace("/pending");
      }
      return;
    }

    if (pathname === "/pending" || isPublicPath) {
      router.replace("/dashboard");
      return;
    }

    if (pathname === "/users" && profile.role !== "admin") {
      router.replace("/dashboard");
    }
  }, [user, profile, loading, pathname, isPublicPath, router]);

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <LoadingSpinner label="Loading" />
      </div>
    );
  }

  if (!user) {
    return isPublicPath ? <>{children}</> : null;
  }

  if (!profile) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <LoadingSpinner label="Loading account" />
      </div>
    );
  }

  if (!profile.approved) {
    return pathname === "/pending" ? <>{children}</> : null;
  }

  if (pathname === "/users" && profile.role !== "admin") {
    return null;
  }

  if (pathname === "/pending" || isPublicPath) {
    return null;
  }

  return <>{children}</>;
};
