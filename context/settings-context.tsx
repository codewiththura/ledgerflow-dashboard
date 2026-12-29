"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/auth-context";
import { canManageAppSettings } from "@/lib/permissions";
import {
  DEFAULT_DATE_FORMAT,
  formatDisplayDate,
  formatDisplayDateTime,
  isValidDateFormat,
  type DateFormatOption,
} from "@/lib/date-format";

export type ThemeMode = "light" | "dark" | "system";

const THEME_STORAGE_KEY = "ledgerflow_theme";
const DATE_FORMAT_STORAGE_KEY = "ledgerflow_date_format";
const DEFAULT_ACCOUNT_STORAGE_KEY = "ledgerflow_default_account";

interface StoredDefaultAccount {
  id: string;
  name: string;
}

interface SettingsContextType {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  dateFormat: DateFormatOption;
  setDateFormat: (format: DateFormatOption) => void;
  formatDate: (value?: string | Date | null) => string;
  formatDateTime: (value?: string | Date | null) => string;
  defaultAccountId: string;
  defaultAccountName: string;
  setDefaultAccount: (accountId: string, accountName: string) => Promise<void>;
  savingDefaultAccount: boolean;
}

const SettingsContext = createContext<SettingsContextType>({
  theme: "light",
  setTheme: () => {},
  dateFormat: DEFAULT_DATE_FORMAT,
  setDateFormat: () => {},
  formatDate: (value) => formatDisplayDate(value, DEFAULT_DATE_FORMAT),
  formatDateTime: (value) => formatDisplayDateTime(value, DEFAULT_DATE_FORMAT),
  defaultAccountId: "",
  defaultAccountName: "",
  setDefaultAccount: async () => {},
  savingDefaultAccount: false,
});

export const useSettings = () => useContext(SettingsContext);

function applyThemeClass(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const shouldUseDark = mode === "dark" || (mode === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", shouldUseDark);
}

function isValidTheme(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { user, profile } = useAuth();
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [dateFormat, setDateFormatState] =
    useState<DateFormatOption>(DEFAULT_DATE_FORMAT);
  const [defaultAccountId, setDefaultAccountId] = useState("");
  const [defaultAccountName, setDefaultAccountName] = useState("");
  const [savingDefaultAccount, setSavingDefaultAccount] = useState(false);

  // Hydrate client preferences after mount to avoid hydration mismatches
  useEffect(() => {
    if (typeof window === "undefined") return;

    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (isValidTheme(savedTheme)) {
        Promise.resolve().then(() => {
          setThemeState(savedTheme);
          applyThemeClass(savedTheme);
        });
      }

      const savedFormat = localStorage.getItem(DATE_FORMAT_STORAGE_KEY);
      if (isValidDateFormat(savedFormat)) {
        Promise.resolve().then(() => {
          setDateFormatState(savedFormat);
        });
      }

      const savedDefaultAccount = localStorage.getItem(
        DEFAULT_ACCOUNT_STORAGE_KEY
      );
      if (savedDefaultAccount) {
        const parsed = JSON.parse(savedDefaultAccount) as StoredDefaultAccount;
        if (parsed?.id) {
          Promise.resolve().then(() => {
            setDefaultAccountId(parsed.id);
            setDefaultAccountName(parsed.name || "");
          });
        }
      }
    } catch (err) {
      console.warn("Failed to read cached settings:", err);
    }
  }, []);

  // Keep DOM `.dark` class synced with theme and OS color-scheme changes
  useEffect(() => {
    applyThemeClass(theme);

    if (typeof window === "undefined" || theme !== "system") return;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => applyThemeClass("system");
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [theme]);

  // Subscribe to global admin-configured settings in Firestore (`settings/app`)
  useEffect(() => {
    if (!user || !profile?.approved) return;

    const settingsRef = doc(db, "settings", "app");
    return onSnapshot(
      settingsRef,
      (snapshot) => {
        if (!snapshot.exists()) return;
        const data = snapshot.data();
        const nextId =
          typeof data.defaultAccountId === "string"
            ? data.defaultAccountId
            : "";
        const nextName =
          typeof data.defaultAccountName === "string"
            ? data.defaultAccountName
            : "";
        setDefaultAccountId(nextId);
        setDefaultAccountName(nextName);
        if (typeof window !== "undefined") {
          try {
            if (nextId) {
              localStorage.setItem(
                DEFAULT_ACCOUNT_STORAGE_KEY,
                JSON.stringify({ id: nextId, name: nextName })
              );
            } else {
              localStorage.removeItem(DEFAULT_ACCOUNT_STORAGE_KEY);
            }
          } catch (err) {
            console.warn("Failed to cache default account:", err);
          }
        }
      },
      (err) => {
        console.warn("Settings subscription error:", err);
      }
    );
  }, [user, profile?.approved]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    applyThemeClass(mode);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, mode);
      } catch (err) {
        console.warn("Failed to save theme preference:", err);
      }
    }
  }, []);

  const setDateFormat = useCallback((format: DateFormatOption) => {
    setDateFormatState(format);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(DATE_FORMAT_STORAGE_KEY, format);
      } catch (err) {
        console.warn("Failed to save date format preference:", err);
      }
    }
  }, []);

  const setDefaultAccount = useCallback(
    async (accountId: string, accountName: string) => {
      if (!canManageAppSettings(profile?.role) || !profile) {
        throw new Error("Only administrators can change the default account.");
      }

      setSavingDefaultAccount(true);
      try {
        await setDoc(
          doc(db, "settings", "app"),
          {
            defaultAccountId: accountId,
            defaultAccountName: accountName,
            updatedAt: new Date().toISOString(),
            updatedBy: profile.uid,
          },
          { merge: true }
        );
        setDefaultAccountId(accountId);
        setDefaultAccountName(accountName);
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(
              DEFAULT_ACCOUNT_STORAGE_KEY,
              JSON.stringify({ id: accountId, name: accountName })
            );
          } catch (err) {
            console.warn("Failed to cache default account:", err);
          }
        }
      } finally {
        setSavingDefaultAccount(false);
      }
    },
    [profile]
  );

  const formatDate = useCallback(
    (value?: string | Date | null) => formatDisplayDate(value, dateFormat),
    [dateFormat]
  );

  const formatDateTime = useCallback(
    (value?: string | Date | null) => formatDisplayDateTime(value, dateFormat),
    [dateFormat]
  );

  const value = useMemo<SettingsContextType>(
    () => ({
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
    }),
    [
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
    ]
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}
