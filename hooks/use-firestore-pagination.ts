/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useState, useEffect, useCallback, useRef, DependencyList } from "react";
import {
  Query,
  getDocs,
  limit,
  startAfter,
  query,
  getCountFromServer,
  QueryDocumentSnapshot,
} from "firebase/firestore";

import {
  DEFAULT_FIRESTORE_TIMEOUT_MS,
  withTimeout,
} from "@/lib/firestore-timeout";

interface UsePaginationResult<T> {
  items: T[];
  loading: boolean;
  error: Error | null;
  page: number;
  pageSize: number;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  totalCount: number;
  hasMore: boolean;
  nextPage: () => void;
  prevPage: () => void;
  refresh: () => Promise<void>;
}

export function useFirestorePagination<T>(
  createQuery: () => Query,
  pageSizeDefault: number = 10,
  deps: DependencyList = [],
  enabled: boolean = true
): UsePaginationResult<T> {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(pageSizeDefault);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMoreFromFetch, setHasMoreFromFetch] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  // Stack of document snapshots representing the start boundary of each page.
  // pageCursorsRef.current[0] corresponds to page 1 (which starts at null).
  // pageCursorsRef.current[1] is the cursor to start page 2, and so on.
  const pageCursorsRef = useRef<(QueryDocumentSnapshot | null)[]>([null]);

  // Tracks the latest active request so slow/stale responses never overwrite newer state.
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Keep createQuery stable to prevent infinite loops, but reference it dynamically.
  const createQueryRef = useRef(createQuery);
  useEffect(() => {
    createQueryRef.current = createQuery;
  }, [createQuery]);

  const fetchCount = useCallback(async () => {
    try {
      const q = createQueryRef.current();
      const snapshot = await withTimeout(
        getCountFromServer(q),
        DEFAULT_FIRESTORE_TIMEOUT_MS,
        "getCountFromServer timeout"
      );
      if (mountedRef.current) {
        setTotalCount(snapshot.data().count);
      }
    } catch (err) {
      console.warn("Error getting collection count:", err);
    }
  }, []);

  // Fetch count and reset page state when dependencies change
  useEffect(() => {
    if (!enabled) return;

    setPage(1);
    pageCursorsRef.current = [null];
    setReloadTick((t) => t + 1);
    void fetchCount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled, fetchCount]);

  // Reset page and cursors when pageSize changes
  useEffect(() => {
    if (!enabled) return;
    setPage(1);
    pageCursorsRef.current = [null];
  }, [pageSize, enabled]);

  const fetchPage = useCallback(
    async (
      pageIndex: number,
      currentSize: number,
      cursor: QueryDocumentSnapshot | null
    ) => {
      const requestId = ++requestIdRef.current;
      setLoading(true);
      setError(null);

      try {
        const baseQ = createQueryRef.current();
        let paginatedQ = query(baseQ, limit(currentSize + 1));

        if (cursor) {
          paginatedQ = query(baseQ, startAfter(cursor), limit(currentSize + 1));
        }

        const snapshot = await withTimeout(
          getDocs(paginatedQ),
          DEFAULT_FIRESTORE_TIMEOUT_MS,
          "getDocs timeout"
        );

        // Ignore stale or unmounted responses
        if (!mountedRef.current || requestId !== requestIdRef.current) {
          return;
        }

        const docs = snapshot.docs;
        const hasMorePage = docs.length > currentSize;
        const pageDocs = hasMorePage ? docs.slice(0, currentSize) : docs;

        const results = pageDocs.map(
          (d) => ({ id: d.id, ...d.data() }) as unknown as T
        );
        setItems(results);
        setHasMoreFromFetch(hasMorePage);
        setError(null);

        // If there is a next page, save the last document's snapshot as the cursor for the next page
        if (hasMorePage && pageDocs.length > 0) {
          const nextCursor = pageDocs[pageDocs.length - 1];
          pageCursorsRef.current[pageIndex] = nextCursor;
        }
      } catch (err) {
        if (!mountedRef.current || requestId !== requestIdRef.current) {
          return;
        }
        console.warn("Pagination fetch error:", err);
        setError(
          err instanceof Error
            ? err
            : new Error("Failed to load records from database.")
        );
      } finally {
        if (mountedRef.current && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    []
  );

  // Fetch current page items
  useEffect(() => {
    if (!enabled) return;
    const cursor =
      pageCursorsRef.current[page - 1] === undefined
        ? null
        : pageCursorsRef.current[page - 1];
    void fetchPage(page, pageSize, cursor);
  }, [page, pageSize, reloadTick, fetchPage, enabled]);

  const hasMore = hasMoreFromFetch || page * pageSize < totalCount;

  const nextPage = useCallback(() => {
    if (hasMore) {
      setPage((p) => p + 1);
    }
  }, [hasMore]);

  const prevPage = useCallback(() => {
    if (page > 1) {
      setPage((p) => p - 1);
    }
  }, [page]);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const cursor =
      pageCursorsRef.current[page - 1] === undefined
        ? null
        : pageCursorsRef.current[page - 1];
    // Run count and page fetch concurrently so a slow count never delays page retry.
    await Promise.allSettled([fetchCount(), fetchPage(page, pageSize, cursor)]);
  }, [enabled, page, pageSize, fetchCount, fetchPage]);

  return {
    items,
    loading,
    error,
    page,
    pageSize,
    setPage,
    setPageSize,
    totalCount,
    hasMore,
    nextPage,
    prevPage,
    refresh,
  };
}
