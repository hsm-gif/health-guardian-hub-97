import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmt, useI18n } from "@/lib/i18n";
import type { TourStep } from "@/lib/help-tours";

const MARGIN = 16;
const GAP = 12;
const PAD = 6;
const CARD_WIDTH = 360;

type Rect = { top: number; left: number; width: number; height: number };

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

/** Card position next to the highlighted element, kept inside the viewport. */
function placeCard(rect: Rect | null, cardHeight: number, rtl: boolean) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(CARD_WIDTH, vw - 2 * MARGIN);
  if (!rect) return { top: Math.max(MARGIN, (vh - cardHeight) / 2), left: (vw - width) / 2, width };
  const below = rect.top + rect.height + PAD + GAP;
  const above = rect.top - PAD - GAP - cardHeight;
  let top: number;
  if (below + cardHeight <= vh - MARGIN) top = below;
  else if (above >= MARGIN) top = above;
  else top = Math.max(MARGIN, vh - cardHeight - MARGIN);
  // Align with the element's start edge (left in LTR, right in RTL).
  let left = rtl ? rect.left + rect.width - width : rect.left;
  left = Math.min(Math.max(MARGIN, left), vw - width - MARGIN);
  return { top, left, width };
}

/**
 * Step-by-step tour over the current page: dims the screen, highlights each
 * step's element and explains it in a card. Escape or "Skip" closes it.
 */
export function GuidedTour({
  steps,
  onClose,
}: {
  steps: TourStep[];
  onClose: (completed: boolean) => void;
}) {
  const { t, dir } = useI18n();
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [cardHeight, setCardHeight] = useState(180);
  const cardRef = useRef<HTMLDivElement>(null);
  // Client-only: the portal targets document.body, which SSR does not have.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const step = steps[index];
  const last = index === steps.length - 1;
  const titleId = "guided-tour-title";

  const measure = useCallback(() => {
    const el = step?.target ? document.querySelector(step.target) : null;
    if (!el) return setRect(null);
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [step]);

  // Bring the element into view, then follow it while the page scrolls or resizes.
  useEffect(() => {
    const el = step?.target ? document.querySelector(step.target) : null;
    el?.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    measure();
    const frame = window.setTimeout(measure, 350);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step, measure]);

  useLayoutEffect(() => {
    if (cardRef.current) setCardHeight(cardRef.current.offsetHeight);
  }, [index, rect, mounted]);

  useEffect(() => {
    cardRef.current?.focus();
  }, [index, mounted]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!mounted || !step) return null;
  const pos = placeCard(rect, cardHeight, dir === "rtl");

  return createPortal(
    <div className="fixed inset-0 z-[100]" dir={dir}>
      {/* Blocks clicks on the page while the tour is open. */}
      <div
        className={rect ? "absolute inset-0" : "absolute inset-0 bg-black/55"}
        aria-hidden="true"
      />
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-lg motion-safe:transition-all motion-safe:duration-200"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + 2 * PAD,
            height: rect.height + 2 * PAD,
            boxShadow: "0 0 0 2px var(--primary), 0 0 0 9999px rgb(0 0 0 / 0.55)",
          }}
        />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="absolute rounded-xl border bg-popover p-4 text-popover-foreground shadow-xl outline-none"
        style={{ top: pos.top, left: pos.left, width: pos.width }}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-base font-semibold">
            {t(step.title)}
          </h2>
          <Button
            variant="ghost"
            size="icon"
            className="-me-2 -mt-2 h-8 w-8 shrink-0"
            aria-label={t("tour_skip")}
            onClick={() => onClose(false)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{t(step.body)}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground" aria-live="polite">
            {fmt(t("tour_step_of"), { n: index + 1, total: steps.length })}
          </span>
          <div className="flex gap-2">
            {index > 0 && (
              <Button size="sm" variant="outline" onClick={() => setIndex(index - 1)}>
                {t("tour_prev")}
              </Button>
            )}
            <Button size="sm" onClick={() => (last ? onClose(true) : setIndex(index + 1))}>
              {last ? t("tour_done") : t("tour_next")}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
