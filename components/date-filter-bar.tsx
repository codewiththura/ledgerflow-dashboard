"use client";

import React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar, X } from "lucide-react";
import {
  DATE_FILTER_OPTIONS,
  INITIAL_DATE_FILTER,
  type DateFilterPreset,
  type DateFilterValue,
} from "@/lib/date-filter-utils";

interface DateFilterBarProps {
  value: DateFilterValue;
  onChange: (next: DateFilterValue) => void;
  className?: string;
}

export function DateFilterBar({
  value,
  onChange,
  className = "",
}: DateFilterBarProps) {
  const isActive = value.preset !== "all";

  const handlePresetChange = (preset: DateFilterPreset) => {
    if (preset === "custom") {
      onChange({
        preset: "custom",
        startDate: value.startDate,
        endDate: value.endDate,
      });
      return;
    }
    onChange({
      preset,
      startDate: "",
      endDate: "",
    });
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <Select
        value={value.preset}
        onValueChange={(val) => handlePresetChange(val as DateFilterPreset)}
      >
        <SelectTrigger className="h-8 w-[142px] text-xs font-sans">
          <Calendar className="h-3.5 w-3.5 text-muted-foreground mr-1 shrink-0" />
          <SelectValue placeholder="All Time" />
        </SelectTrigger>
        <SelectContent>
          {DATE_FILTER_OPTIONS.map((opt) => (
            <SelectItem key={opt.value} value={opt.value} className="text-xs">
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {value.preset === "custom" && (
        <div className="flex items-center gap-1.5 rounded-md border border-border bg-card px-2 h-8">
          <Input
            type="date"
            value={value.startDate}
            onChange={(e) =>
              onChange({ ...value, startDate: e.target.value })
            }
            aria-label="Start date"
            className="h-6 w-[118px] border-none p-0 text-xs tabular-nums focus-visible:ring-0 bg-transparent"
          />
          <span className="text-[11px] text-muted-foreground">to</span>
          <Input
            type="date"
            value={value.endDate}
            onChange={(e) => onChange({ ...value, endDate: e.target.value })}
            aria-label="End date"
            className="h-6 w-[118px] border-none p-0 text-xs tabular-nums focus-visible:ring-0 bg-transparent"
          />
        </div>
      )}

      {isActive && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => onChange(INITIAL_DATE_FILTER)}
          aria-label="Clear date filter"
          title="Clear date filter"
          className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}
