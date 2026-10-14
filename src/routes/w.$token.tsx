import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarCheck, Clock, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { withPublicLayout } from "@/components/layout/PublicLayout";
import { useI18n } from "@/lib/i18n";
import { localeFor } from "@/lib/format";
import { acceptWaitlistOffer, getWaitlistOffer } from "@/lib/waitlist.functions";

// Waitlist offer link sent by SMS (É5 / 3.2): a cancelled slot, offered for 30 minutes.
export const Route = createFileRoute("/w/$token")({
  component: withPublicLayout(WaitlistOfferPage),
});

const ERRORS: Record<string, string> = {
  offer_expired: "wl_offer_expired",
  offer_accepted: "wl_offer_taken",
  offer_cancelled: "wl_offer_taken",
  offer_slot_taken: "wl_offer_taken",
  offer_not_found: "wl_offer_not_found",
};

function WaitlistOfferPage() {
  const { token } = Route.useParams();
  const { t, lang } = useI18n();
  const getFn = useServerFn(getWaitlistOffer);
  const acceptFn = useServerFn(acceptWaitlistOffer);
  const { data, isLoading } = useQuery({
    queryKey: ["waitlist-offer", token],
    queryFn: () => getFn({ data: { token } }),
  });
  const accept = useMutation({ mutationFn: () => acceptFn({ data: { token } }) });

  const offer = data?.offer;
  const when = offer
    ? new Date(offer.slotAt).toLocaleString(localeFor(lang), {
        weekday: "long",
        day: "numeric",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Algiers",
      })
    : "";
  const errorKey = accept.error ? (ERRORS[accept.error.message] ?? "error") : null;
  const closedKey =
    offer && offer.status !== "sent" ? (ERRORS[`offer_${offer.status}`] ?? "wl_offer_taken") : null;

  return (
    <div className="container mx-auto max-w-lg px-4 py-10">
      <Card>
        <CardContent className="space-y-4 p-6 text-center">
          <CalendarCheck className="mx-auto h-10 w-10 text-primary" />
          <h1 className="text-xl font-semibold">{t("wl_offer_title")}</h1>
          {isLoading ? (
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          ) : !offer ? (
            <p className="text-muted-foreground">{t("wl_offer_not_found")}</p>
          ) : (
            <>
              <div>
                <p className="font-medium">{offer.doctor?.full_name}</p>
                <p className="text-sm text-muted-foreground">
                  {[
                    offer.doctor?.specialty,
                    offer.doctor?.clinic_name,
                    offer.doctor?.clinic_address,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <p className="flex items-center justify-center gap-2 text-lg">
                <Clock className="h-5 w-5" /> {when}
              </p>
              {accept.isSuccess ? (
                <p className="font-medium text-primary">{t("wl_offer_booked")}</p>
              ) : closedKey || errorKey ? (
                <p className="text-destructive">{t(errorKey ?? closedKey!)}</p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">{t("wl_offer_hint")}</p>
                  <Button size="lg" onClick={() => accept.mutate()} disabled={accept.isPending}>
                    {accept.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    {t("wl_offer_accept")}
                  </Button>
                </>
              )}
            </>
          )}
          <Button asChild variant="link">
            <Link to="/medecins">{t("dir_title")}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
