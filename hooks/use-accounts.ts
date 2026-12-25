"use client";

import { useMemo } from "react";
import { collection, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useFirestoreCollection } from "@/hooks/use-firestore-collection";
import type { Account } from "@/types/account";

/**
 * Subscribes to the ordered accounts collection in real time.
 */
export function useAccounts(enabled: boolean = true) {
  const accountsQuery = useMemo(
    () =>
      enabled
        ? query(collection(db, "accounts"), orderBy("name", "asc"))
        : null,
    [enabled]
  );

  const { items: accounts, loading, error } =
    useFirestoreCollection<Account>(accountsQuery);

  return { accounts, loading, error };
}
