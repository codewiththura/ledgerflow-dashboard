/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  type DependencyList,
} from "react";
import {
  type Query,
  type QueryDocumentSnapshot,
  getCountFromServer,
  limit,
  query,
  startAfter,
} from "firebase/firestore";
import { getDocsWithTimeout } from "@/lib/firestore-utils";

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

/**
 * Cursor-based Firestore pagination hook with stale-request protection and timeout cleanup.
 */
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

  const pageCursorsRef = useRef<(QueryDocumentSnapshot | null)[]>([null]);
  const activeRequestIdRef = useRef(0);
  const createQueryRef = useRef(createQuery);

  useEffect(() => {
    createQueryRef.current = createQuery;
  }, [createQuery]);

  // Fetch total count and reset pagination when dependencies change
  useEffect(() => {
    if (!enabled) return;

    let active = true;
    async function fetchCount() {
      try {
        const snapshot = await getCountFromServer(createQueryRef.current());
        if (active) {
          setTotalCount(snapshot.data().count);
        }
      } catch (err) {
        console.error("Error getting count:", err);
      }
    }

    setPage(1);
    pageCursorsRef.current = [null];
    fetchCount();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled]);

  // Reset cursors when pageSize changes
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
      const requestId = ++activeRequestIdRef.current;
      setLoading(true);
      setError(null);

      try {
        const baseQ = createQueryRef.current();
        const paginatedQ = cursor
          ? query(baseQ, startAfter(cursor), limit(currentSize + 1))
          : query(baseQ, limit(currentSize + 1));

        const snapshot = await getDocsWithTimeout(paginatedQ);

        // Ignore stale response if a newer request started
        if (requestId !== activeRequestIdRef.current) return;

        const docs = snapshot.docs;
        const hasMorePage = docs.length > currentSize;
        const pageDocs = hasMorePage ? docs.slice(0, currentSize) : docs;

        setItems(
          pageDocs.map((d) => ({ id: d.id, ...d.data() } as unknown as T))
        );

        if (hasMorePage && pageDocs.length > 0) {
          pageCursorsRef.current[pageIndex] = pageDocs[pageDocs.length - 1];
        }
      } catch (err) {
        if (requestId !== activeRequestIdRef.current) return;
        console.error("Pagination fetch error:", err);
        setError(err instanceof Error ? err : new Error("Failed to load records"));
      } finally {
        if (requestId === activeRequestIdRef.current) {
          setLoading(false);
        }
      }
    },
    []
  );

  // Fetch current page when page/pageSize/enabled changes
  useEffect(() => {
    if (!enabled) return;
    const cursor = pageCursorsRef.current[page - 1] ?? null;
    fetchPage(page, pageSize, cursor);
  }, [page, pageSize, fetchPage, enabled]);

  const nextPage = useCallback(() => {
    if (page * pageSize < totalCount) {
      setPage((p) => p + 1);
    }
  }, [page, pageSize, totalCount]);

  const prevPage = useCallback(() => {
    if (page > 1) {
      setPage((p) => p - 1);
    }
  }, [page]);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const countSnap = await getCountFromServer(createQueryRef.current());
      setTotalCount(countSnap.data().count);
    } catch (err) {
      console.error("Error updating count on refresh:", err);
    }
    const cursor = pageCursorsRef.current[page - 1] ?? null;
    await fetchPage(page, pageSize, cursor);
  }, [enabled, page, pageSize, fetchPage]);

  const hasMore = page * pageSize < totalCount;

  return useMemo(
    () => ({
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
    }),
    [
      items,
      loading,
      error,
      page,
      pageSize,
      totalCount,
      hasMore,
      nextPage,
      prevPage,
      refresh,
    ]
  );
}
