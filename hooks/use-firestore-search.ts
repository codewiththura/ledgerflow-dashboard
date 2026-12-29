/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  DependencyList,
} from "react";
import { Query, getDocs } from "firebase/firestore";
import { paginateItems } from "@/lib/search-utils";
import {
  DEFAULT_FIRESTORE_TIMEOUT_MS,
  withTimeout,
} from "@/lib/firestore-timeout";

interface UseFirestoreSearchOptions<T> {
  createQuery: () => Query;
  matcher: (item: T, query: string) => boolean;
  sort?: (items: T[]) => T[];
  forceClientMode?: boolean;
  deps?: DependencyList;
  enabled?: boolean;
  pageSizeDefault?: number;
  debounceMs?: number;
}

interface UseFirestoreSearchResult<T> {
  searchInput: string;
  setSearchInput: (value: string) => void;
  debouncedQuery: string;
  isSearching: boolean;
  isClientMode: boolean;
  clearSearch: () => void;
  resetPage: () => void;
  items: T[];
  loading: boolean;
  error: Error | null;
  page: number;
  pageSize: number;
  setPageSize: (size: number) => void;
  totalCount: number;
  hasMore: boolean;
  nextPage: () => void;
  prevPage: () => void;
  invalidateCache: () => Promise<void>;
  retry: () => Promise<void>;
}

/**
 * On-demand full-collection search & sort hook with in-memory caching.
 * Keeps normal server pagination untouched while search and custom sort are inactive,
 * then fetches all accessible records once when searching or sorting.
 */
export function useFirestoreSearch<T>({
  createQuery,
  matcher,
  sort,
  forceClientMode = false,
  deps = [],
  enabled = true,
  pageSizeDefault = 10,
  debounceMs = 250,
}: UseFirestoreSearchOptions<T>): UseFirestoreSearchResult<T> {
  const [searchInput, setSearchInputState] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [cachedItems, setCachedItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(pageSizeDefault);

  const cacheLoadedRef = useRef(false);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);
  const createQueryRef = useRef(createQuery);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    createQueryRef.current = createQuery;
  }, [createQuery]);

  // Reset cache whenever access-scoping dependencies change (e.g. role change)
  useEffect(() => {
    cacheLoadedRef.current = false;
    setCachedItems([]);
    setError(null);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled]);

  // Debounce user typing; clear immediately when input becomes empty
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setDebouncedQuery("");
      setPage(1);
      return;
    }

    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
      setPage(1);
    }, debounceMs);

    return () => clearTimeout(timer);
  }, [searchInput, debounceMs]);

  const fetchAllRecords = useCallback(async () => {
    if (!enabled) return;
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    try {
      const q = createQueryRef.current();
      const snapshot = await withTimeout(
        getDocs(q),
        DEFAULT_FIRESTORE_TIMEOUT_MS,
        "getDocs timeout"
      );

      if (!mountedRef.current || requestId !== requestIdRef.current) {
        return;
      }

      const docs = snapshot.docs.map(
        (d) => ({ id: d.id, ...d.data() }) as unknown as T
      );
      setCachedItems(docs);
      cacheLoadedRef.current = true;
      setError(null);
    } catch (err) {
      if (!mountedRef.current || requestId !== requestIdRef.current) {
        return;
      }
      console.warn("Search fetch error:", err);
      setError(
        err instanceof Error
          ? err
          : new Error("Failed to load records for search.")
      );
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [enabled]);

  const isSearching = debouncedQuery.length > 0;
  const isClientMode = isSearching || forceClientMode;

  // Trigger initial full fetch once the user starts searching or sorting
  useEffect(() => {
    if (!enabled || !isClientMode || cacheLoadedRef.current) return;
    void fetchAllRecords();
  }, [enabled, isClientMode, fetchAllRecords]);

  const processedItems = useMemo(() => {
    if (!isClientMode) return [];
    const filtered = isSearching
      ? cachedItems.filter((item) => matcher(item, debouncedQuery))
      : cachedItems;
    return sort ? sort(filtered) : filtered;
  }, [cachedItems, debouncedQuery, isSearching, isClientMode, matcher, sort]);

  const pagination = useMemo(
    () => paginateItems(processedItems, page, pageSize),
    [processedItems, page, pageSize]
  );

  const setSearchInput = useCallback((value: string) => {
    setSearchInputState(value);
  }, []);

  const clearSearch = useCallback(() => {
    setSearchInputState("");
    setDebouncedQuery("");
    setError(null);
    setPage(1);
  }, []);

  const resetPage = useCallback(() => {
    setPage(1);
  }, []);

  const setPageSize = useCallback((size: number) => {
    setPageSizeState(size);
    setPage(1);
  }, []);

  const nextPage = useCallback(() => {
    if (pagination.hasMore) {
      setPage(pagination.safePage + 1);
    }
  }, [pagination.hasMore, pagination.safePage]);

  const prevPage = useCallback(() => {
    if (pagination.safePage > 1) {
      setPage(pagination.safePage - 1);
    }
  }, [pagination.safePage]);

  const invalidateCache = useCallback(async () => {
    cacheLoadedRef.current = false;
    if (isClientMode) {
      await fetchAllRecords();
    } else {
      setCachedItems([]);
    }
  }, [isClientMode, fetchAllRecords]);

  const retry = useCallback(async () => {
    cacheLoadedRef.current = false;
    await fetchAllRecords();
  }, [fetchAllRecords]);

  return {
    searchInput,
    setSearchInput,
    debouncedQuery,
    isSearching,
    isClientMode,
    clearSearch,
    resetPage,
    items: pagination.pageItems,
    loading,
    error,
    page: pagination.safePage,
    pageSize,
    setPageSize,
    totalCount: pagination.totalCount,
    hasMore: pagination.hasMore,
    nextPage,
    prevPage,
    invalidateCache,
    retry,
  };
}
