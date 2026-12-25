"use client";

import React from "react";

interface VisibilityBadgeProps {
  shared: boolean;
  onClick?: () => void;
  interactive?: boolean;
}

export function VisibilityBadge({
  shared,
  onClick,
  interactive = false,
}: VisibilityBadgeProps) {
  const badgeClasses = shared
    ? "bg-green-100 hover:bg-green-200 text-green-800 dark:bg-green-950/30 dark:text-green-400 border-none font-sans font-normal"
    : "bg-zinc-100 hover:bg-zinc-200 text-zinc-800 dark:bg-zinc-950/30 dark:text-zinc-400 border-none font-sans font-normal";

  const label = shared ? "Shared" : "Only Me";

  if (interactive && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
        title="Click to toggle visibility"
      >
        <span
          className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs cursor-pointer ${badgeClasses}`}
        >
          {label}
        </span>
      </button>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs ${badgeClasses}`}
    >
      {label}
    </span>
  );
}
