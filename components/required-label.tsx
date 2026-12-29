"use client";

import React from "react";
import { Label } from "@/components/ui/label";

interface RequiredLabelProps {
  htmlFor?: string;
  children: React.ReactNode;
  required?: boolean;
  className?: string;
}

export const RequiredLabel: React.FC<RequiredLabelProps> = ({
  htmlFor,
  children,
  required = false,
  className = "",
}) => {
  return (
    <Label
      htmlFor={htmlFor}
      className={`flex items-center gap-0.5 text-xs font-medium text-foreground ${className}`}
    >
      {children}
      {required && (
        <span className="text-destructive" aria-hidden="true">
          *
        </span>
      )}
    </Label>
  );
};
