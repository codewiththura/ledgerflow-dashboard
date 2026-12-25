"use client";

import React from "react";

interface TooltipHelperProps {
  content: string;
}

export function TooltipHelper({ content }: TooltipHelperProps) {
  return (
    <span className="group relative inline-block cursor-help ml-1 font-normal font-sans">
      <span
        className="inline-flex items-center justify-center h-3.5 w-3.5 rounded-full bg-muted text-[9px] text-muted-foreground hover:bg-accent hover:text-accent-foreground border border-border"
        aria-label={content}
      >
        ?
      </span>
      <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block w-48 p-2 bg-popover text-popover-foreground text-[10px] rounded border border-border shadow-md z-50 normal-case leading-normal text-center font-normal pointer-events-none">
        {content}
        <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-popover" />
      </span>
    </span>
  );
}
