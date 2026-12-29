"use client";

import React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from "recharts";
import type { ChannelBreakdownItem } from "@/lib/dashboard-utils";

interface SalesByChannelCardProps {
  items: ChannelBreakdownItem[];
}

const CHANNEL_COLORS: Record<string, string> = {
  facebook: "#2563EB",
  tiktok: "#EC4899",
  telegram: "#0EA5E9",
  web: "#10B981",
  person: "#F59E0B",
  other: "#64748B",
};

export function SalesByChannelCard({ items }: SalesByChannelCardProps) {
  return (
    <Card className="border-border shadow-sm overflow-hidden flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="text-md font-sans">Sales by Channel</CardTitle>
        <CardDescription className="text-xs font-sans">
          Collected revenue and orders by customer source.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col gap-4">
        {items.length === 0 ? (
          <div className="flex h-[200px] items-center justify-center text-muted-foreground text-sm font-sans">
            No sales in this period.
          </div>
        ) : (
          <>
            <div className="h-[180px] -ml-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={items}
                  layout="vertical"
                  margin={{ top: 0, right: 12, bottom: 0, left: 0 }}
                >
                  <XAxis
                    type="number"
                    stroke="#888888"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) =>
                      v >= 1_000_000
                        ? `${(v / 1_000_000).toFixed(1)}M`
                        : v >= 1_000
                          ? `${Math.round(v / 1_000)}k`
                          : `${v}`
                    }
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    stroke="#888888"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={72}
                  />
                  <Tooltip
                    formatter={(value) => [
                      `Ks ${Number(value ?? 0).toLocaleString()}`,
                      "Collected",
                    ]}
                    contentStyle={{
                      background: "var(--popover, #FFFFFF)",
                      color: "var(--popover-foreground, #09090B)",
                      border: "1px solid var(--border, #E2E8F0)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="revenue" radius={[0, 4, 4, 0]} maxBarSize={22}>
                    {items.map((item) => (
                      <Cell
                        key={item.channel}
                        fill={CHANNEL_COLORS[item.channel] || "#6366F1"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="divide-y divide-border border-t border-border pt-1">
              {items.map((item) => (
                <div
                  key={item.channel}
                  className="flex items-center justify-between py-2 text-xs font-sans gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          CHANNEL_COLORS[item.channel] || "#6366F1",
                      }}
                    />
                    <span className="font-medium truncate">{item.label}</span>
                    <span className="text-muted-foreground tabular-nums">
                      ({item.orders})
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="font-semibold">
                      Ks {item.revenue.toLocaleString()}
                    </span>
                    <span className="text-muted-foreground w-[42px] text-right">
                      {item.sharePercent.toFixed(0)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
