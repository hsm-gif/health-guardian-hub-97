import { useEffect, useRef, useState, useCallback } from "react";

const ACTIVITY_EVENTS = ["mousedown", "keydown", "touchstart", "scroll", "click"] as const;

type Options = {
  /** Total inactivity timeout in ms before forced logout. */
  timeoutMs?: number;
  /** Time before logout when warning modal appears. */
  warningMs?: number;
  /** Whether the watcher is active (e.g. only when user is authenticated). */
  enabled?: boolean;
  /** Called when timer expires. */
  onLogout: () => void | Promise<void>;
};

/**
 * Tracks user activity and triggers logout after inactivity.
 * Returns warning state so UI can prompt the user before forced logout.
 */
export function useIdleLogout({
  timeoutMs = 15 * 60 * 1000,
  warningMs = 60 * 1000,
  enabled = true,
  onLogout,
}: Options) {
  const [warning, setWarning] = useState(false);
  const [remainingMs, setRemainingMs] = useState(timeoutMs);
  const lastActivityRef = useRef<number>(Date.now());
  const warnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onLogoutRef = useRef(onLogout);
  onLogoutRef.current = onLogout;

  const clearTimers = useCallback(() => {
    if (warnTimerRef.current) clearTimeout(warnTimerRef.current);
    if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
    if (tickRef.current) clearInterval(tickRef.current);
    warnTimerRef.current = null;
    logoutTimerRef.current = null;
    tickRef.current = null;
  }, []);

  const reset = useCallback(() => {
    if (!enabled) return;
    lastActivityRef.current = Date.now();
    setWarning(false);
    setRemainingMs(timeoutMs);
    clearTimers();
    warnTimerRef.current = setTimeout(
      () => {
        setWarning(true);
        setRemainingMs(warningMs);
        tickRef.current = setInterval(() => {
          const left = timeoutMs - (Date.now() - lastActivityRef.current);
          setRemainingMs(Math.max(0, left));
        }, 1000);
      },
      Math.max(0, timeoutMs - warningMs),
    );
    logoutTimerRef.current = setTimeout(() => {
      clearTimers();
      void onLogoutRef.current();
    }, timeoutMs);
  }, [enabled, timeoutMs, warningMs, clearTimers]);

  useEffect(() => {
    if (!enabled) {
      clearTimers();
      setWarning(false);
      return;
    }
    reset();
    const handler = () => {
      // Only count activity as "reset" when not in warning state; while warning,
      // user must explicitly click "stay signed in" to dismiss.
      if (!warning) reset();
    };
    ACTIVITY_EVENTS.forEach((ev) => window.addEventListener(ev, handler, { passive: true }));
    return () => {
      ACTIVITY_EVENTS.forEach((ev) => window.removeEventListener(ev, handler));
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, warning]);

  return { warning, remainingMs, stayActive: reset };
}
