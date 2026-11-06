import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { availableSteps, findTour, type Tour, type TourStep } from "@/lib/help-tours";
import { GuidedTour } from "@/components/help/GuidedTour";

type HelpContext = {
  /** Tour available on the current page for the current user. */
  pageTour: Tour | null;
  startTour: (tour: Tour) => void;
};

const Ctx = createContext<HelpContext>({ pageTour: null, startTour: () => {} });

export function useHelp() {
  return useContext(Ctx);
}

const exists = (selector: string) => Boolean(document.querySelector(selector));

/** Waits until at least one highlighted element of the tour is on the page. */
function whenReady(tour: Tour, timeoutMs: number, cb: () => void) {
  const started = Date.now();
  const id = window.setInterval(() => {
    const ready = tour.steps.some((s) => s.target && exists(s.target));
    if (ready || Date.now() - started > timeoutMs) {
      window.clearInterval(id);
      if (ready) cb();
    }
  }, 250);
  return () => window.clearInterval(id);
}

/**
 * Guided tours for the signed-in workspace: starts a page's tour on the user's
 * first visit (once per tour version) and lets the "?" panel replay it.
 */
export function HelpProvider({ children }: { children: ReactNode }) {
  const { user, roles } = useAuth();
  const { pathname } = useLocation();
  const qc = useQueryClient();
  const [active, setActive] = useState<{ tour: Tour; steps: TourStep[] } | null>(null);
  const shownThisSession = useRef(new Set<string>());
  const pageTour = findTour(pathname, roles);

  const progress = useQuery({
    queryKey: ["help-tour-progress", user?.id],
    enabled: Boolean(user),
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.from("help_tour_progress").select("tour_id, version");
      if (error) throw error;
      // A plain object: the query cache is persisted as JSON (src/router.tsx),
      // where a Map would come back as {} and lose `.get`.
      return Object.fromEntries((data ?? []).map((r) => [r.tour_id, r.version])) as Record<
        string,
        number
      >;
    },
  });

  const startTour = useCallback((tour: Tour) => {
    const steps = availableSteps(tour, exists);
    if (steps.length) setActive({ tour, steps });
  }, []);

  // First visit: only when progress is known, so a failing query never nags.
  useEffect(() => {
    if (!pageTour || !progress.isSuccess || active) return;
    if ((progress.data[pageTour.id] ?? 0) >= pageTour.version) return;
    if (shownThisSession.current.has(pageTour.id)) return;
    return whenReady(pageTour, 5000, () => {
      shownThisSession.current.add(pageTour.id);
      startTour(pageTour);
    });
  }, [pageTour, progress.isSuccess, progress.data, active, startTour]);

  // Leaving the page ends its tour.
  useEffect(() => {
    if (active && !active.tour.match(pathname)) setActive(null);
  }, [pathname, active]);

  const close = async (completed: boolean) => {
    if (!active) return;
    const { tour } = active;
    setActive(null);
    if (!user) return;
    const { error } = await supabase.from("help_tour_progress").upsert({
      user_id: user.id,
      tour_id: tour.id,
      version: tour.version,
      completed,
      updated_at: new Date().toISOString(),
    });
    if (!error) qc.invalidateQueries({ queryKey: ["help-tour-progress", user.id] });
  };

  return (
    <Ctx.Provider value={{ pageTour, startTour }}>
      {children}
      {active && <GuidedTour key={active.tour.id} steps={active.steps} onClose={close} />}
    </Ctx.Provider>
  );
}
