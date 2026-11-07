import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Copy, Save, Trash2 } from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  listPaymentProviders,
  updatePaymentProvider,
  setProviderSecret,
  deleteProviderSecret,
} from "@/lib/payments.functions";
import { useI18n, fmt } from "@/lib/i18n";

type Field = { key: string; label: string; placeholder?: string; secret?: boolean };

export function ProviderConfigForm({
  code,
  title,
  description,
  fields,
  webhookPath,
  helpUrl,
}: {
  code: "chargily" | "satim_cib" | "edahabia" | "stripe";
  title: string;
  description: string;
  fields: Field[];
  webhookPath: string;
  helpUrl?: string;
}) {
  const { t } = useI18n();
  const { isPlatformAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!authLoading && !isPlatformAdmin) navigate({ to: "/dashboard" });
  }, [authLoading, isPlatformAdmin, navigate]);

  const list = useServerFn(listPaymentProviders);
  const upd = useServerFn(updatePaymentProvider);
  const setSecret = useServerFn(setProviderSecret);
  const delSecret = useServerFn(deleteProviderSecret);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["payment-providers"],
    queryFn: () => list(),
    enabled: isPlatformAdmin,
  });
  const provider = data?.providers.find((p) => p.code === code);

  const [values, setValues] = useState<Record<string, string>>({});

  const saveAll = useMutation({
    mutationFn: async () => {
      const entries = Object.entries(values).filter(([, v]) => v && v.length > 0);
      for (const [key_name, value] of entries) {
        await setSecret({ data: { provider_code: code, key_name, value } });
      }
    },
    onSuccess: () => {
      setValues({});
      qc.invalidateQueries({ queryKey: ["payment-providers"] });
      toast.success(t("pcf_saved"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateProv = useMutation({
    mutationFn: upd,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["payment-providers"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const removeKey = useMutation({
    mutationFn: (key_name: string) => delSecret({ data: { provider_code: code, key_name } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-providers"] });
      toast.success(t("pcf_deleted"));
    },
  });

  if (authLoading || !isPlatformAdmin) return null;
  if (isLoading || !provider) return <div>{t("state_loading")}</div>;

  const webhookUrl = `${typeof window !== "undefined" ? window.location.origin : ""}${webhookPath}`;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button asChild size="sm" variant="ghost">
            <Link to="/admin/payments" aria-label={t("nav_back")}>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
        </div>
        <Badge variant={provider.enabled ? "default" : "secondary"}>
          {provider.enabled ? t("active") : t("inactive")}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("pcf_general")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label>{t("pay_mode")}</Label>
            <Select
              value={provider.mode}
              onValueChange={(v) =>
                updateProv.mutate({ data: { code, mode: v as "test" | "live" } })
              }
            >
              <SelectTrigger aria-label={t("pay_mode")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="test">{t("pcf_test_sandbox")}</SelectItem>
                <SelectItem value="live">{t("pay_production")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("currency")}</Label>
            <Input
              aria-label={t("currency")}
              defaultValue={provider.currency}
              onBlur={(e) =>
                e.target.value !== provider.currency &&
                updateProv.mutate({ data: { code, currency: e.target.value.toUpperCase() } })
              }
            />
          </div>
          <div className="flex items-end gap-2">
            <Switch
              checked={provider.enabled}
              disabled={provider.configured_keys.length === 0}
              onCheckedChange={(v) => updateProv.mutate({ data: { code, enabled: v } })}
            />
            <Label className="mb-2">{t("pcf_enable")}</Label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("pcf_merchant_ids")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {fields.map((f) => {
            const isSet = provider.configured_keys.includes(f.key);
            return (
              <div key={f.key} className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <div>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">{f.label}</Label>
                    {isSet && <span className="text-xs text-success">{t("pcf_configured")}</span>}
                  </div>
                  <Input
                    type={f.secret ? "password" : "text"}
                    placeholder={isSet ? "•••••••• (remplacer)" : (f.placeholder ?? "")}
                    value={values[f.key] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                </div>
                {isSet && (
                  <Button
                    aria-label={t("delete")}
                    variant="ghost"
                    size="icon"
                    className="self-end"
                    onClick={() => removeKey.mutate(f.key)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>
            );
          })}
          <div className="flex justify-end pt-2">
            <Button onClick={() => saveAll.mutate()} disabled={saveAll.isPending}>
              <Save className="me-2 h-4 w-4" /> {t("save")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("pcf_callback")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert>
            <AlertTitle>{t("pcf_webhook")}</AlertTitle>
            <AlertDescription className="mt-2 space-y-2">
              <p className="text-xs">{fmt(t("pay_webhook_copy"), { provider: title })}</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded bg-muted px-2 py-1 text-xs break-all">
                  {webhookUrl}
                </code>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t("a11y_copy")}
                  onClick={() => {
                    navigator.clipboard.writeText(webhookUrl);
                    toast.success(t("pcf_url_copied"));
                  }}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              {helpUrl && (
                <a
                  href={helpUrl}
                  target="_blank"
                  rel="noopener"
                  className="text-xs text-primary underline"
                >
                  {t("pcf_docs")}
                </a>
              )}
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </div>
  );
}
