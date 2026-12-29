"use client";

import React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import type { SortField, SortState } from "@/lib/sort-utils";
import { cn } from "@/lib/utils";

interface SortableTableHeadProps {
  label: string;
  field: SortField;
  sort: SortState | null;
  onToggle: (field: SortField) => void;
  align?: "left" | "right";
  className?: string;
}

export function SortableTableHead({
  label,
  field,
  sort,
  onToggle,
  align = "left",
  className,
}: SortableTableHeadProps) {
  const isActive = sort?.field === field;
  const direction = isActive ? sort.direction : null;

  const ariaSort: "none" | "ascending" | "descending" =
    direction === "asc"
      ? "ascending"
      : direction === "desc"
        ? "descending"
        : "none";

  const nextHint =
    direction === null
      ? `Sort by ${label} (ascending)`
      : direction === "asc"
        ? `Sort by ${label} (descending)`
        : `Clear ${label} sort`;

  return (
    <TableHead
      aria-sort={ariaSort}
      className={cn(
        "h-9 px-3 text-xs font-medium text-muted-foreground",
        align === "right" && "text-right",
        className
      )}
    >
      <button
        type="button"
        onClick={() => onToggle(field)}
        title={nextHint}
        aria-label={nextHint}
        className={cn(
          "inline-flex items-center gap-1 rounded px-1 py-0.5 -mx-1 cursor-pointer transition-colors hover:text-foreground hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isActive && "text-foreground font-semibold",
          align === "right" && "flex-row-reverse"
        )}
      >
        <span>{label}</span>
        {direction === "asc" ? (
          <ArrowUp className="h-3.5 w-3.5 shrink-0 text-primary" />
        ) : direction === "desc" ? (
          <ArrowDown className="h-3.5 w-3.5 shrink-0 text-primary" />
        ) : (
          <ArrowUpDown className="h-3 w-3 shrink-0 opacity-60" />
        )}
      </button>
    </TableHead>
  );
}
