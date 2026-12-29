"use client";

import React, { useEffect, useRef, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/auth-context";
import { useSettings, type ThemeMode } from "@/context/settings-context";
import { canManageAppSettings } from "@/lib/permissions";
import { NavLayout } from "@/components/nav-layout";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataErrorState } from "@/components/data-error-state";
import { getActionErrorMessage } from "@/lib/firestore-error";
import { isAccountClosed } from "@/lib/account-access";
import {
  DATE_FORMAT_OPTIONS,
  type DateFormatOption,
} from "@/lib/date-format";
import { Check, Loader2, Monitor, Moon, Sun } from "lucide-react";

interface AccountOption {
  id: string;
  name: string;
}

const THEME_OPTIONS: Array<{
  value: ThemeMode;
  label: string;
  icon: typeof Sun;
}> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

export default function SettingsPage() {
  const { profile } = useAuth();
  const isAdmin = canManageAppSettings(profile?.role);
  const {
    theme,
    setTheme,
    dateFormat,
    setDateFormat,
    formatDate,
    formatDateTime,
    defaultAccountId,
    defaultAccountName,
    setDefaultAccount,
    savingDefaultAccount,
  } = useSettings();

  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(isAdmin);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isAdmin) return;

    const q = query(collection(db, "accounts"), orderBy("name", "asc"));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: AccountOption[] = [];
        snapshot.forEach((d) => {
          const data = d.data();
          if (isAccountClosed({ status: data.status })) return;
          list.push({ id: d.id, name: String(data.name || "") });
        });
        setAccounts(list);
        setLoadError(null);
        setLoadingAccounts(false);
      },
      (err) => {
        console.warn("Settings accounts subscription error:", err);
        setLoadError(err);
        setLoadingAccounts(false);
      }
    );
  }, [isAdmin, retryKey]);

  const handleRetryAccounts = () => {
    setLoadError(null);
    setLoadingAccounts(true);
    setRetryKey((k) => k + 1);
  };

  const activeSelection = selectedAccountId || defaultAccountId || "";
  const isDirty =
    activeSelection !== "" && activeSelection !== defaultAccountId;

  const handleSaveDefaultAccount = async () => {
    setSaveError(null);
    setSaveMessage(null);
    const matched = accounts.find((acc) => acc.id === activeSelection);
    if (!matched) {
      setSaveError("Please select a valid account.");
      return;
    }

    try {
      await setDefaultAccount(matched.id, matched.name);
      setSelectedAccountId("");
      setSaveMessage(`Default account set to ${matched.name}.`);
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => setSaveMessage(null), 3500);
    } catch (err) {
      console.warn("Failed to save default account:", err);
      setSaveError(
        getActionErrorMessage(err, "Failed to save default account.")
      );
    }
  };

  const sampleNow = new Date();

  return (
    <NavLayout>
      <div className="space-y-4 max-w-2xl">
        {/* Appearance */}
        <Card className="border-border shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold font-sans">
              Appearance
            </CardTitle>
            <CardDescription className="text-xs font-sans">
              Choose how LedgerFlow looks on this device.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/40 p-1">
              {THEME_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.value;
                return (
                  <Button
                    key={opt.value}
                    type="button"
                    variant={active ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setTheme(opt.value)}
                    className="h-8 px-3 text-xs"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </Button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Date Format */}
        <Card className="border-border shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold font-sans">
              Date Format
            </CardTitle>
            <CardDescription className="text-xs font-sans">
              Applied consistently across tables, details, and activity logs.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="max-w-xs">
              <Select
                value={dateFormat}
                onValueChange={(val) => setDateFormat(val as DateFormatOption)}
              >
                <SelectTrigger className="w-full h-9 text-xs">
                  <SelectValue placeholder="Select date format" />
                </SelectTrigger>
                <SelectContent>
                  {DATE_FORMAT_OPTIONS.map((opt) => (
                    <SelectItem
                      key={opt.value}
                      value={opt.value}
                      className="text-xs"
                    >
                      <span>{opt.label}</span>
                      <span className="ml-2 text-muted-foreground tabular-nums">
                        — {opt.example}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs font-sans flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-muted-foreground">
                Preview date:{" "}
                <strong className="text-foreground tabular-nums">
                  {formatDate(sampleNow)}
                </strong>
              </span>
              <span className="text-muted-foreground">
                Preview timestamp:{" "}
                <strong className="text-foreground tabular-nums">
                  {formatDateTime(sampleNow)}
                </strong>
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Default Account (Admin Only) */}
        {isAdmin && (
          <Card className="border-border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold font-sans">
                Default Account
              </CardTitle>
              <CardDescription className="text-xs font-sans">
                Pre-selected in all Sale, Income, Expense, and Adjustment modals.
                Standard users only see this account.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadError !== null && (
                <DataErrorState
                  error={loadError}
                  context="accounts"
                  variant="banner"
                  onRetry={handleRetryAccounts}
                  retrying={loadingAccounts}
                  onDismiss={() => setLoadError(null)}
                />
              )}
              {saveError && (
                <Alert variant="destructive" className="py-2">
                  <AlertDescription className="text-xs">
                    {saveError}
                  </AlertDescription>
                </Alert>
              )}
              {saveMessage && (
                <Alert className="py-2 bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:text-emerald-400">
                  <AlertDescription className="text-xs flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5" />
                    {saveMessage}
                  </AlertDescription>
                </Alert>
              )}

              {loadingAccounts ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading accounts...
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <Select
                    value={activeSelection}
                    onValueChange={(val) => {
                      setSelectedAccountId(val);
                      setSaveMessage(null);
                      setSaveError(null);
                    }}
                  >
                    <SelectTrigger className="w-full sm:max-w-xs h-9 text-xs">
                      <SelectValue placeholder="Select default account" />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((acc) => (
                        <SelectItem
                          key={acc.id}
                          value={acc.id}
                          className="text-xs"
                        >
                          {acc.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleSaveDefaultAccount()}
                    disabled={!isDirty || savingDefaultAccount}
                  >
                    {savingDefaultAccount ? "Saving..." : "Save Default"}
                  </Button>
                </div>
              )}

              {defaultAccountName && (
                <p className="text-[11px] text-muted-foreground font-sans">
                  Current default:{" "}
                  <span className="font-medium text-foreground">
                    {defaultAccountName}
                  </span>
                </p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </NavLayout>
  );
}
