"use client";

import React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AlertCircle, RefreshCw, X } from "lucide-react";
import { formatFirestoreError } from "@/lib/firestore-error";

interface DataErrorStateProps {
  error: unknown;
  context?: string;
  variant?: "inline" | "banner";
  onRetry?: () => void;
  retrying?: boolean;
  onDismiss?: () => void;
  className?: string;
}

export function DataErrorState({
  error,
  context = "data",
  variant = "inline",
  onRetry,
  retrying = false,
  onDismiss,
  className = "",
}: DataErrorStateProps) {
  const formatted = formatFirestoreError(error, context);

  if (variant === "banner") {
    return (
      <Alert
        variant="destructive"
        className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${className}`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <AlertTitle className="text-xs font-semibold">
              {formatted.title}
            </AlertTitle>
            <AlertDescription className="text-xs mt-0.5">
              {formatted.message}
            </AlertDescription>
          </div>
        </div>
        {(onRetry || onDismiss) && (
          <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
            {onRetry && formatted.isRetryable && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={onRetry}
                disabled={retrying}
                className="border-destructive/30 hover:bg-destructive/10 text-destructive"
              >
                <RefreshCw
                  className={`h-3 w-3 ${retrying ? "animate-spin" : ""}`}
                />
                {retrying ? "Retrying..." : "Retry"}
              </Button>
            )}
            {onDismiss && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onDismiss}
                aria-label="Dismiss error"
                className="h-6 w-6 text-destructive hover:bg-destructive/10"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        )}
      </Alert>
    );
  }

  return (
    <div
      role="alert"
      className={`flex flex-col items-center justify-center py-10 px-4 text-center space-y-3 ${className}`}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertCircle className="h-5 w-5" />
      </div>
      <div className="space-y-1 max-w-md">
        <p className="text-sm font-semibold text-foreground font-sans">
          {formatted.title}
        </p>
        <p className="text-xs text-muted-foreground font-sans">
          {formatted.message}
        </p>
      </div>
      {onRetry && formatted.isRetryable && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          disabled={retrying}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`}
          />
          {retrying ? "Retrying..." : "Try Again"}
        </Button>
      )}
    </div>
  );
}
