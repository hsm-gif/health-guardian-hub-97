import { useEffect } from "react";
import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { persistQueryClient } from "@tanstack/react-query-persist-client";
import { routeTree } from "./routeTree.gen";
import { isOffline, readStoredSession } from "@/lib/offline-access";
import { createEncryptedPersister, idbVaultStore, LEGACY_CACHE_KEY } from "@/lib/offline-vault";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import { reportClientError } from "@/lib/monitoring/client";

/** Error screen of a page, inside its layout; the error is reported (src/lib/monitoring). */
function RouteError({ error, reset }: { error: unknown; reset: () => void }) {
  useEffect(() => {
    console.error(error);
    reportClientError(error);
  }, [error]);
  return <ErrorState onRetry={reset} />;
}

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

  // Persist the query cache so the last records opened stay readable offline.
  // Encrypted on the device and bound to the signed-in user (see offline-vault).
  // Skipped during SSR. Only persists successful queries.
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(LEGACY_CACHE_KEY);
    } catch {
      // storage unavailable
    }
    if (typeof indexedDB !== "undefined" && window.crypto?.subtle) {
      const persister = createEncryptedPersister({
        store: idbVaultStore(),
        getOwner: async () => {
          const { supabase } = await import("@/integrations/supabase/client");
          const { data } = await supabase.auth.getSession();
          // Offline with an expired token: the stored session still names the user.
          return (
            data.session?.user.id ?? (isOffline() ? (readStoredSession()?.user.id ?? null) : null)
          );
        },
      });
      persistQueryClient({
        // Cast to bypass duplicate QueryClient type from nested @tanstack/query-core versions.
        queryClient: queryClient as unknown as Parameters<
          typeof persistQueryClient
        >[0]["queryClient"],
        persister,
        maxAge: 1000 * 60 * 60 * 24,
        dehydrateOptions: {
          shouldDehydrateQuery: (q) => q.state.status === "success",
        },
      });
    }
  }

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultPendingComponent: () => <LoadingState />,
    defaultErrorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
  });

  return router;
};
