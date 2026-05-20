import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { hasConsent, setConsent } from "@/lib/storefront-tracker";

export function ConsentBanner({ mode }: { mode: "required" | "optional" | "disabled" }) {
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
          Nous utilisons des cookies pour mesurer la performance de cette page et améliorer votre
          expérience. Vous pouvez accepter ou refuser.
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
            Refuser
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setConsent("granted");
              setShow(false);
              window.location.reload();
            }}
          >
            Accepter
          </Button>
        </div>
      </div>
    </div>
  );
}
