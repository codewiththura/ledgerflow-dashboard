"use client";

import React from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationControlsProps {
  page: number;
  pageSize: number;
  totalCount: number;
  onPageSizeChange: (size: number) => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  hasMore: boolean;
  loading?: boolean;
}

export function PaginationControls({
  page,
  pageSize,
  totalCount,
  onPageSizeChange,
  onPrevPage,
  onNextPage,
  hasMore,
  loading = false,
}: PaginationControlsProps) {
  const fromRecord = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const toRecord = Math.min(page * pageSize, totalCount);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-2.5 border-t border-border bg-card text-xs">
      <div className="flex items-center gap-2 text-muted-foreground tabular-nums">
        <span>Rows</span>
        <Select
          value={pageSize.toString()}
          onValueChange={(val) => onPageSizeChange(parseInt(val, 10))}
          disabled={loading}
        >
          <SelectTrigger size="sm" className="w-[62px] text-xs">
            <SelectValue placeholder={pageSize.toString()} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="5">5</SelectItem>
            <SelectItem value="10">10</SelectItem>
            <SelectItem value="20">20</SelectItem>
            <SelectItem value="50">50</SelectItem>
          </SelectContent>
        </Select>
        <span className="pl-2 border-l border-border">
          {fromRecord}–{toRecord} of {totalCount}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <span className="text-muted-foreground tabular-nums mr-1.5">
          Page {page} of {Math.max(1, Math.ceil(totalCount / pageSize))}
        </span>
        <Button
          variant="outline"
          size="icon-sm"
          onClick={onPrevPage}
          disabled={page <= 1 || loading}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          onClick={onNextPage}
          disabled={!hasMore || loading}
          aria-label="Next page"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
