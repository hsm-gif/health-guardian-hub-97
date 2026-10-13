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
import {
  listPaymentProviders,
  updatePaymentProvider,
} from "@/lib/payments.functions";

export function PaymentsOverview() {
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

  if (authLoading || !isPlatformAdmin) return null;

  const mut = useMutation({
    mutationFn: update,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-providers"] });
      toast.success("Mise à jour");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <div>Chargement…</div>;

  const providers = data?.providers ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <CreditCard className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Paiements</h1>
            <p className="text-sm text-muted-foreground">
              Configurer les passerelles SATIM-CIB, Edahabia et Stripe.
            </p>
          </div>
        </div>
        <Button asChild variant="outline">
          <Link to="/admin/payments/transactions">
            <ListChecks className="mr-2 h-4 w-4" /> Journal transactions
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
                    {p.enabled ? "Actif" : "Inactif"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Mode</span>
                  <Badge variant="outline">{p.mode === "live" ? "Production" : "Test"}</Badge>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Devise</span>
                  <span className="font-mono">{p.currency}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Identifiants</span>
                  {configured ? (
                    <span className="inline-flex items-center gap-1 text-success">
                      <Check className="h-4 w-4" /> {p.configured_keys.length}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-warning">
                      <X className="h-4 w-4" /> Non saisis
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between border-t pt-3">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={p.enabled}
                      disabled={!configured || mut.isPending}
                      onCheckedChange={(v) =>
                        mut.mutate({ data: { code: p.code, enabled: v } })
                      }
                    />
                    <span className="text-xs text-muted-foreground">Activer</span>
                  </div>
                  <Button asChild size="sm">
                    <Link to={`/admin/payments/${slug}` as "/admin/payments/satim"}>
                      Configurer <ChevronRight className="ml-1 h-4 w-4" />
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
          <CardTitle className="text-base">Comment ça marche</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>1. Ouvrez un compte marchand auprès de SATIM, Algérie Poste ou Stripe.</p>
          <p>2. Copiez les identifiants (merchant ID, clé secrète, webhook secret) dans la page de configuration du provider.</p>
          <p>3. Activez le provider — le checkout client utilisera immédiatement les vraies clés sans nouveau déploiement.</p>
          <p>4. Les transactions et webhooks reçus apparaîtront dans le journal.</p>
        </CardContent>
      </Card>
    </div>
  );
}
