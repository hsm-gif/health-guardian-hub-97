import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { hasConsent, setConsent } from "@/lib/storefront-tracker";
import { useI18n } from "@/lib/i18n";

export function ConsentBanner({ mode }: { mode: "required" | "optional" | "disabled" }) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (mode === "disabled" || mode === "optional") return;
    if (typeof window === "undefined") return;
    if (hasConsent(mode)) return;
    if (localStorage.getItem("sf_consent") === "denied") return;
    setShow(true);
  }, [mode]);
  if (!show) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t bg-background/95 p-4 backdrop-blur">
      <div className="container mx-auto flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {t("consent_text")}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setConsent("denied");
              setShow(false);
            }}
          >
            {t("reject")}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setConsent("granted");
              setShow(false);
              window.location.reload();
            }}
          >
            {t("common_accept")}
          </Button>
        </div>
      </div>
    </div>
  );
}
