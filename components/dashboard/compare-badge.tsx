"use client";

import React from "react";
import { ArrowDown, ArrowUp } from "lucide-react";

interface CompareBadgeProps {
  current: number;
  previous: number;
  isCurrency?: boolean;
  isExpense?: boolean;
}

export function CompareBadge({
  current,
  previous,
  isCurrency = true,
  isExpense = false,
}: CompareBadgeProps) {
  const diff = current - previous;

  let percent = 0;
  if (previous !== 0) {
    percent = (diff / previous) * 100;
  } else if (current !== 0) {
    percent = current > 0 ? 100 : -100;
  }

  if (diff === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground bg-muted/40 rounded-md">
        0%
      </span>
    );
  }

  const isPositiveChange = diff > 0;
  const isFavorable = isExpense ? !isPositiveChange : isPositiveChange;

  const colorClass = isFavorable
    ? "text-emerald-600 dark:text-emerald-400"
    : "text-rose-600 dark:text-rose-400";

  const Icon = isPositiveChange ? ArrowUp : ArrowDown;
  const prefix = isPositiveChange ? "+" : "-";

  const formattedDiff = isCurrency
    ? `${Math.abs(diff).toLocaleString()} Ks`
    : Math.abs(diff).toLocaleString();

  const formattedPercent = `(${prefix}${Math.abs(percent).toFixed(1)}%)`;

  return (
    <span
      className={`inline-flex items-center gap-0.5 text-xs font-medium rounded-full transition-all duration-300 ${colorClass}`}
    >
      <Icon className="h-3 w-3 sm:h-3.5 sm:w-3.5 stroke-[2.5]" />
      <span>
        {prefix}
        {formattedDiff} {formattedPercent}
      </span>
    </span>
  );
}
