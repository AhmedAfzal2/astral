import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { defaultShouldDehydrateQuery, QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import type { ReactNode } from "react";

const DAY_MS = 24 * 60 * 60 * 1000;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      // Kept at least as long as the saved copy, so offline data isn't thrown away.
      gcTime: DAY_MS,
    },
  },
});

const persister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: "astral-query-cache",
  throttleTime: 2000,
});

/**
 * Data loading for the whole app (React Query), with the cache saved on the phone.
 * "Plan online, use offline": the last loaded data is shown straight away on the next
 * launch, even with no signal, and refreshed in the background when there is.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: DAY_MS,
        // Change this string when a saved response would no longer match the code.
        buster: "astral-1",
        // A query can opt out of being saved with `meta: { persist: false }`.
        dehydrateOptions: {
          shouldDehydrateQuery: (q) => q.meta?.persist !== false && defaultShouldDehydrateQuery(q),
        },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
