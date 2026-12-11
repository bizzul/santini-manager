"use client";

import { ModalProvider } from "@/components/modal/provider";
import { Providers as ThemeProviders } from "../app/Theme/providers";
import { SessionMonitor } from "@/components/session-monitor";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { Suspense, useState, useEffect } from "react";
import { GlobalVoiceAssistant } from "@/components/voice-assistant/GlobalVoiceAssistant";
import { GlobalSupportAssistant } from "@/components/assistance/GlobalSupportAssistant";
import { PwaRegister } from "@/components/pwa/pwa-register";
import { PwaHomeGate } from "@/components/pwa/pwa-home-gate";
import { OreModeGate } from "@/components/pwa/ore-mode-gate";
import { QUERY_CACHE_PERSIST_KEY } from "@/lib/cache-keys";
import { SHOW_AI_ASSISTANTS } from "@/lib/feature-visibility";

// Query keys that should be persisted to localStorage
// ONLY persist stable data that doesn't affect navigation or permissions
// DO NOT persist: site-modules, kanbans-list, kanban-tasks, tasks,
// kanban-categories, inventory
// These need to be always fresh for multi-user collaboration
//
// DO NOT persist "user-context": localStorage is shared across ALL windows
// of the same browser (it is NOT isolated per tab). On a shared PC this lets
// the logged-in identity written by one window leak into another after a
// reload or PWA reopen (the async restore can race past the QueryHydration
// user-change check). It now lives only in React Query's in-memory cache and
// each tab refetches it from /api/auth/me on mount. Keep it out of this list.
const PERSISTABLE_QUERY_KEYS = [
  "site-data", // Site/tenant info keyed by domain — no per-user fields
  // NOTE: kanban-categories is NOT persisted because it can be created/modified
  // and all users need to see updates immediately
];

// Check if a query should be persisted
function shouldPersistQuery(queryKey: unknown): boolean {
  if (!Array.isArray(queryKey) || queryKey.length === 0) return false;
  const firstKey = queryKey[0];
  return (
    typeof firstKey === "string" && PERSISTABLE_QUERY_KEYS.includes(firstKey)
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  // Track if we're on the client (for SSR safety)
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  // Create QueryClient with optimized defaults for performance
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Data is considered fresh for 5 minutes - won't refetch during this time
            staleTime: 5 * 60 * 1000,
            // Keep unused data in cache for 30 minutes (in memory)
            // For persisted queries, gcTime is longer
            gcTime: 30 * 60 * 1000,
            // Don't refetch on window focus for most queries (reduces unnecessary requests)
            refetchOnWindowFocus: false,
            // Retry failed requests only twice
            retry: 2,
            // Don't retry immediately, wait a bit
            retryDelay: (attemptIndex) =>
              Math.min(1000 * 2 ** attemptIndex, 30000),
          },
        },
      })
  );

  const [persister] = useState(() => {
    if (typeof window === "undefined") return undefined;
    return createSyncStoragePersister({
      storage: window.localStorage,
      key: QUERY_CACHE_PERSIST_KEY,
      throttleTime: 1000,
    });
  });

  const appShell = (
    <ModalProvider>
      <ThemeProviders>
        <SessionMonitor />
        {SHOW_AI_ASSISTANTS ? (
          <Suspense>
            <GlobalSupportAssistant />
            <GlobalVoiceAssistant />
          </Suspense>
        ) : null}
        <PwaRegister />
        <PwaHomeGate />
        <OreModeGate />
        {children}
      </ThemeProviders>
    </ModalProvider>
  );

  // Always keep QueryClientProvider mounted to avoid context gaps during hydration.
  if (!isClient || !persister) {
    return (
      <QueryClientProvider client={queryClient}>{appShell}</QueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister,
          // Cache persists for 24 hours
          maxAge: 1000 * 60 * 60 * 24,
          // Only persist specific stable queries
          dehydrateOptions: {
            shouldDehydrateQuery: (query) => {
              // Only persist if query was successful and is in our allowed list
              return (
                query.state.status === "success" &&
                shouldPersistQuery(query.queryKey)
              );
            },
          },
        }}
      >
        {appShell}
      </PersistQueryClientProvider>
    </QueryClientProvider>
  );
}
