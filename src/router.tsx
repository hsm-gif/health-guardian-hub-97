import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { persistQueryClient } from "@tanstack/react-query-persist-client";
import { routeTree } from "./routeTree.gen";
import { ErrorState, LoadingState } from "@/components/common/PageStates";

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        gcTime: 1000 * 60 * 60 * 24, // 24h — required for the persister to retain entries
        staleTime: 1000 * 30,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });

  // Persist query cache to localStorage so cached data stays available offline.
  // Skipped during SSR. Only persists successful queries.
  if (typeof window !== "undefined") {
    try {
      const persister = createSyncStoragePersister({
        storage: window.localStorage,
        key: "medilink-query-cache",
        throttleTime: 1000,
      });
      persistQueryClient({
        // Cast to bypass duplicate QueryClient type from nested @tanstack/query-core versions.
        queryClient: queryClient as unknown as Parameters<typeof persistQueryClient>[0]["queryClient"],
        persister,
        maxAge: 1000 * 60 * 60 * 24,
        dehydrateOptions: {
          shouldDehydrateQuery: (q) => q.state.status === "success",
        },
      });
    } catch {
      // localStorage unavailable (private mode, quota) — fall back to in-memory cache
    }
  }

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultPendingComponent: () => <LoadingState />,
    defaultErrorComponent: ({ error, reset }) => {
      console.error(error);
      return <ErrorState onRetry={reset} />;
    },
  });

  return router;
};

