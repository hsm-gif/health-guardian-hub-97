import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { useI18n } from "@/lib/i18n";

/**
 * Discreet banner shown when the browser reports it is offline.
 * Pairs with the persisted react-query cache so cached data stays usable.
 */
export function OfflineBanner() {
  const { lang } = useI18n();
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (online) return null;

  const label =
    lang === "ar"
      ? "أنت غير متصل — يتم عرض البيانات المخزنة"
      : lang === "en"
        ? "You're offline — showing cached data"
        : lang === "ber"
          ? "Ulac tuqqna — askan n yisefka yettwaḥerzen"
          : "Vous êtes hors-ligne — données en cache affichées";

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-amber-500/90 px-4 py-1.5 text-xs font-medium text-amber-950 backdrop-blur"
    >
      <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </div>
  );
}
