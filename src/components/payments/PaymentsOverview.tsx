import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Link, useNavigate } from "@tanstack/react-router";
import { CreditCard, Check, X, ChevronRight, ListChecks } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { listPaymentProviders, updatePaymentProvider } from "@/lib/payments.functions";
import { useI18n } from "@/lib/i18n";

export function PaymentsOverview() {
  const { t } = useI18n();
  const { isPlatformAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!authLoading && !isPlatformAdmin) navigate({ to: "/dashboard" });
  }, [authLoading, isPlatformAdmin, navigate]);

  const list = useServerFn(listPaymentProviders);
  const update = useServerFn(updatePaymentProvider);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["payment-providers"],
    queryFn: () => list(),
    enabled: isPlatformAdmin,
  });

  const mut = useMutation({
    mutationFn: update,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-providers"] });
      toast.success(t("so_updated"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // After every hook: returning earlier changed the hook count once the
  // session was loaded, and React stopped rendering the page.
  if (authLoading || !isPlatformAdmin) return null;

  if (isLoading) return <div>{t("state_loading")}</div>;

  const providers = data?.providers ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <CreditCard className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">{t("nav_payments")}</h1>
            <p className="text-sm text-muted-foreground">{t("pay_desc")}</p>
          </div>
        </div>
        <Button asChild variant="outline">
          <Link to="/admin/payments/transactions">
            <ListChecks className="me-2 h-4 w-4" /> {t("pay_tx_log")}
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {providers.map((p) => {
          const configured = p.configured_keys.length > 0;
          const slug =
            p.code === "satim_cib"
              ? "satim"
              : p.code === "edahabia"
                ? "edahabia"
                : p.code === "chargily"
                  ? "chargily"
                  : "stripe";
          return (
            <Card key={p.code}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{p.label}</CardTitle>
                  <Badge variant={p.enabled ? "default" : "secondary"}>
                    {p.enabled ? t("active") : t("inactive")}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t("pay_mode")}</span>
                  <Badge variant="outline">
                    {p.mode === "live" ? t("pay_production") : t("pay_test")}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t("currency")}</span>
                  <span className="font-mono">{p.currency}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t("pay_credentials")}</span>
                  {configured ? (
                    <span className="inline-flex items-center gap-1 text-success">
                      <Check className="h-4 w-4" /> {p.configured_keys.length}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-warning">
                      <X className="h-4 w-4" /> {t("pay_not_entered")}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between border-t pt-3">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={p.enabled}
                      disabled={!configured || mut.isPending}
                      onCheckedChange={(v) => mut.mutate({ data: { code: p.code, enabled: v } })}
                    />
                    <span className="text-xs text-muted-foreground">{t("pay_enable")}</span>
                  </div>
                  <Button asChild size="sm">
                    <Link to={`/admin/payments/${slug}` as "/admin/payments/satim"}>
                      {t("ui_configure")} <ChevronRight className="ms-1 h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("pay_how")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>{t("pay_step1")}</p>
          <p>{t("pay_step2")}</p>
          <p>{t("pay_step3")}</p>
          <p>{t("pay_step4")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
