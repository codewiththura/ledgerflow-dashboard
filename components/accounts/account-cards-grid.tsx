"use client";

import React from "react";
import { Edit } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TooltipHelper } from "@/components/tooltip-helper";
import { formatCurrency } from "@/lib/format";
import type { Account } from "@/types/account";

interface AccountCardsGridProps {
  accounts: Account[];
  cashInByAccount: Record<string, number>;
  cashOutByAccount: Record<string, number>;
  isAdmin: boolean;
  onEditAccount: (account: Account) => void;
}

export function AccountCardsGrid({
  accounts,
  cashInByAccount,
  cashOutByAccount,
  isAdmin,
  onEditAccount,
}: AccountCardsGridProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {accounts.map((acc) => (
        <Card
          key={acc.id}
          className="border-border shadow-sm bg-card hover:shadow-md transition-shadow"
        >
          <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0">
            <div>
              <CardTitle className="text-md font-bold font-sans capitalize">
                {acc.name}
              </CardTitle>
              <CardDescription className="text-xs font-sans">
                Created{" "}
                {acc.createdAt
                  ? new Date(acc.createdAt).toLocaleDateString()
                  : "-"}
              </CardDescription>
            </div>
            {isAdmin && (
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                onClick={() => onEditAccount(acc)}
                title="Edit Account Details"
              >
                <Edit className="h-4 w-4" />
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex justify-between items-center text-sm border-b border-border/40 pb-1">
              <span className="text-muted-foreground flex items-center">
                Initial Balance
                <TooltipHelper content="The starting capital/float base when this account was created." />
              </span>
              <span className="font-semibold text-muted-foreground">
                {formatCurrency(acc.initialBalance)}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm border-b border-border/40 pb-1">
              <span className="text-muted-foreground font-sans flex items-center">
                Current Balance
                <TooltipHelper content="Initial Balance + Total Cash In - Total Cash Out." />
              </span>
              <span className="font-bold text-foreground">
                {formatCurrency(acc.currentBalance)}
              </span>
            </div>
            <div className="flex justify-between items-center text-xs border-b border-border/40 pb-1">
              <span className="text-muted-foreground flex items-center">
                Total Cash In
                <TooltipHelper content="Sales income (product sales & paid service installments) + custom income + manual cash-in adjustments." />
              </span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(cashInByAccount[acc.id] || 0)}
              </span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-muted-foreground flex items-center">
                Total Cash Out
                <TooltipHelper content="Operational expenses paid from this account + manual cash-out adjustments." />
              </span>
              <span className="font-semibold text-rose-600 dark:text-rose-400">
                {formatCurrency(cashOutByAccount[acc.id] || 0)}
              </span>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
