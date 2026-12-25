"use client";

import React from "react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { TopProductMetric } from "@/lib/dashboard-utils";
import { formatCurrency } from "@/lib/format";

interface TopProductsTableProps {
  topProducts: TopProductMetric[];
}

export function TopProductsTable({ topProducts }: TopProductsTableProps) {
  return (
    <Card className="border-border shadow-sm">
      <CardHeader>
        <CardTitle className="text-md font-sans">Top Selling Items</CardTitle>
        <CardDescription className="text-xs font-sans font-normal">
          Most purchased offerings and services by volume.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {topProducts.length === 0 ? (
          <div className="flex h-[200px] items-center justify-center text-muted-foreground text-sm font-sans">
            No items sold in this period.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="text-center">Qty</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {topProducts.map((p) => (
                <TableRow key={`${p.category}-${p.name}`}>
                  <TableCell className="font-medium max-w-[160px] truncate">
                    <div className="flex items-center gap-2">
                      <span className="truncate">{p.name}</span>
                      {p.category === "service" ? (
                        <Badge className="bg-purple-100 hover:bg-purple-100 text-purple-800 dark:bg-purple-950/40 dark:text-purple-400 border-none font-sans font-normal text-[10px] py-0 px-1.5 h-4 shrink-0">
                          Service
                        </Badge>
                      ) : (
                        <Badge className="bg-blue-100 hover:bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-400 border-none font-sans font-normal text-[10px] py-0 px-1.5 h-4 shrink-0">
                          Product
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-center font-sans">
                    {p.quantity}
                  </TableCell>
                  <TableCell className="text-right font-bold font-sans">
                    {formatCurrency(p.revenue)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
