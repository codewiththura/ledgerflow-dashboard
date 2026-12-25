"use client";

import React from "react";
import { Edit, Eye, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { VisibilityBadge } from "@/components/visibility-badge";
import { formatCurrency } from "@/lib/format";
import { getInstallmentSummary } from "@/lib/sales-utils";
import type { Sale } from "@/types/transaction";

interface SalesTableProps {
  sales: Sale[];
  isAdmin: boolean;
  onView: (sale: Sale) => void;
  onEdit: (sale: Sale) => void;
  onDelete: (saleId: string) => void;
  onToggleVisibility: (sale: Sale) => void;
}

function ServicePaymentBadge({ sale }: { sale: Sale }) {
  const { paidCount, totalCount, status } = getInstallmentSummary(
    sale.installments
  );

  if (status === "paid") {
    return (
      <Badge
        variant="outline"
        className="text-[10px] px-1.5 py-0 h-4 bg-green-50 text-green-700 dark:bg-green-950/20 dark:text-green-400 border-green-200 dark:border-green-800/30 font-normal"
      >
        Fully Paid
      </Badge>
    );
  }
  if (status === "unpaid") {
    return (
      <Badge
        variant="outline"
        className="text-[10px] px-1.5 py-0 h-4 bg-red-50 text-red-700 dark:bg-red-950/20 dark:text-red-400 border-red-200 dark:border-red-800/30 font-normal"
      >
        Unpaid
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="text-[10px] px-1.5 py-0 h-4 bg-yellow-50 text-yellow-700 dark:bg-yellow-950/20 dark:text-yellow-400 border-yellow-200 dark:border-yellow-800/30 font-normal"
    >
      Partially Paid ({paidCount}/{totalCount})
    </Badge>
  );
}

export function SalesTable({
  sales,
  isAdmin,
  onView,
  onEdit,
  onDelete,
  onToggleVisibility,
}: SalesTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>Products</TableHead>
          <TableHead>Transaction</TableHead>
          <TableHead>Method</TableHead>
          <TableHead className="text-right">Total Amount</TableHead>
          {isAdmin && <TableHead className="text-center">Visibility</TableHead>}
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sales.map((sale) => {
          const isService = sale.saleType === "service";
          const productsTitle = isService
            ? sale.serviceName
            : sale.products?.map((p) => p.name).join(", ");
          const productsLabel = isService
            ? sale.serviceName || "-"
            : sale.products && sale.products.length > 0
              ? sale.products.length > 1
                ? `${sale.products[0].name} ..`
                : sale.products[0].name
              : "-";

          const installmentSummary = isService
            ? getInstallmentSummary(sale.installments)
            : null;

          return (
            <TableRow key={sale.id}>
              <TableCell className="whitespace-nowrap">{sale.date}</TableCell>
              <TableCell className="font-medium">
                {sale.customerSocialName || "-"}
              </TableCell>
              <TableCell className="max-w-[150px] truncate" title={productsTitle}>
                {productsLabel}
              </TableCell>
              <TableCell>
                <div className="flex flex-col">
                  <span className="font-medium">{sale.transactionName}</span>
                  <div className="flex gap-1.5 mt-1 items-center">
                    {isService ? (
                      <>
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 py-0 h-4 bg-purple-50 text-purple-700 dark:bg-purple-950/20 dark:text-purple-400 border-purple-200 dark:border-purple-800/30 font-normal"
                        >
                          Service
                        </Badge>
                        <ServicePaymentBadge sale={sale} />
                      </>
                    ) : (
                      <Badge
                        variant="outline"
                        className="text-[10px] px-1.5 py-0 h-4 bg-blue-50 text-blue-700 dark:bg-blue-950/20 dark:text-blue-400 border-blue-200 dark:border-blue-800/30 font-normal"
                      >
                        Product
                      </Badge>
                    )}
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <Badge
                  variant="outline"
                  className="font-sans font-normal border-border bg-muted/30"
                >
                  {sale.transactionMethod}
                </Badge>
              </TableCell>
              <TableCell className="text-right font-bold font-sans">
                {formatCurrency(sale.total)}
                {installmentSummary && sale.installments && (
                  <div className="text-[10px] text-muted-foreground font-normal">
                    Paid: {formatCurrency(installmentSummary.paidAmount)}
                  </div>
                )}
                {sale.discountAmount ? (
                  <div className="text-[10px] text-red-600 font-normal">
                    ({formatCurrency(sale.discountAmount)} discount)
                  </div>
                ) : null}
              </TableCell>
              {isAdmin && (
                <TableCell className="text-center">
                  <VisibilityBadge
                    shared={sale.shared}
                    interactive
                    onClick={() => onToggleVisibility(sale)}
                  />
                </TableCell>
              )}
              <TableCell className="text-right">
                <div className="flex justify-end gap-2">
                  <Button
                    onClick={() => onView(sale)}
                    size="icon"
                    variant="outline"
                    className="h-8 w-8"
                    title="View Sale Details"
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button
                    onClick={() => onEdit(sale)}
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 text-primary border-border"
                    title="Edit Sale"
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    onClick={() => onDelete(sale.id)}
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 text-destructive hover:bg-destructive/10 border-destructive/20"
                    title="Delete Sale"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
