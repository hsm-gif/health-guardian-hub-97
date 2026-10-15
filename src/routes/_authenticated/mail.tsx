import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { Loader2 } from "lucide-react";

// Professional mail (É9 prototype): the webmail module loads on demand; the
// access guard opens this page only when the module is switched on
// (src/modules/registry.ts) for a professional role.
const MailApp = lazy(() => import("@/modules/mail/ui/MailApp"));

export const Route = createFileRoute("/_authenticated/mail")({
  component: () => (
    <Suspense
      fallback={<Loader2 className="mx-auto mt-16 h-6 w-6 animate-spin text-muted-foreground" />}
    >
      <MailApp />
    </Suspense>
  ),
});
