"use client";

import React from "react";

interface LoadingSpinnerProps {
  label?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<LoadingSpinnerProps["size"]>, string> = {
  sm: "h-6 w-6 border-2",
  md: "h-8 w-8 border-4",
  lg: "h-12 w-12 border-4",
};

export function LoadingSpinner({
  label,
  size = "md",
  className = "py-12",
}: LoadingSpinnerProps) {
  return (
    <div className={`flex flex-col items-center justify-center gap-2 ${className}`}>
      <div
        className={`${SIZE_CLASSES[size]} animate-spin rounded-full border-primary border-t-transparent`}
        role="status"
        aria-label={label || "Loading"}
      />
      {label && (
        <p className="text-sm text-muted-foreground font-sans">{label}</p>
      )}
    </div>
  );
}
