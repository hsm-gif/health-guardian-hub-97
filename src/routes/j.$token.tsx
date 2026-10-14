import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { getTeleconsultationByToken } from "@/lib/teleconsultations.functions";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/j/$token")({
  component: JoinByToken,
});

function JoinByToken() {
  const { t } = useI18n();
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const lookup = useServerFn(getTeleconsultationByToken);
  const [error, setError] = useState<string | null>(null);
  const [tcId, setTcId] = useState<string | null>(null);

  useEffect(() => {
    lookup({ data: { token } })
      .then((r) => setTcId(r.teleconsultation.id))
      .catch((e) => setError(e.message ?? t("tc_join_invalid")));
  }, [token, lookup]);

  useEffect(() => {
    if (!loading && user && tcId) {
      navigate({ to: "/teleconsultation/$id", params: { id: tcId } });
    }
  }, [loading, user, tcId, navigate]);

  if (error) {
    return (
      <div className="container max-w-md py-16">
        <Card>
          <CardHeader>
            <CardTitle>{t("tc_join_invalid")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">{error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading || !tcId) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container max-w-md py-16">
        <Card>
          <CardHeader>
            <CardTitle>{t("tc_join_title")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("tc_join_must_login")}
            </p>
            <div className="flex gap-2">
              <Button asChild className="flex-1">
                <a
                  href={`/login?redirect=${encodeURIComponent(`/teleconsultation/${tcId}`)}`}
                >
                  {t("sign_in")}
                </a>
              </Button>
              <Button asChild variant="outline" className="flex-1">
                <a
                  href={`/signup?redirect=${encodeURIComponent(`/teleconsultation/${tcId}`)}`}
                >
                  {t("sign_up")}
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return null;
}
