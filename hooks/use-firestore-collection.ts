"use client";

import { useEffect, useState } from "react";
import { onSnapshot, type Query } from "firebase/firestore";

interface UseFirestoreCollectionResult<T> {
  items: T[];
  loading: boolean;
  error: Error | null;
}

interface SubscriptionState<T> {
  queryRef: Query | null;
  items: T[];
  error: Error | null;
}

/**
 * Generic typed hook for subscribing to a real-time Firestore query.
 * Pass a stable memoized `queryRef` (or `null` to skip subscribing).
 */
export function useFirestoreCollection<T>(
  queryRef: Query | null,
  mapIdKey: string = "id"
): UseFirestoreCollectionResult<T> {
  const [state, setState] = useState<SubscriptionState<T>>({
    queryRef: null,
    items: [],
    error: null,
  });

  useEffect(() => {
    if (!queryRef) return;

    const unsubscribe = onSnapshot(
      queryRef,
      (snapshot) => {
        const list = snapshot.docs.map(
          (d) => ({ [mapIdKey]: d.id, ...d.data() } as T)
        );
        setState({ queryRef, items: list, error: null });
      },
      (err) => {
        console.error("Firestore subscription error:", err);
        setState({ queryRef, items: [], error: err });
      }
    );

    return () => unsubscribe();
  }, [queryRef, mapIdKey]);

  if (!queryRef) {
    return { items: [], loading: false, error: null };
  }

  const isCurrent = state.queryRef === queryRef;
  return {
    items: isCurrent ? state.items : [],
    loading: !isCurrent,
    error: isCurrent ? state.error : null,
  };
}
