import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import {
  getMyPlan,
  listPlans,
  listMyPayments,
  requestPlanUpgrade,
  createProofUploadUrl,
} from "@/lib/subscriptions.functions";
import { Check, Sparkles, Crown, Zap } from "lucide-react";
import { localeFor } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/billing")({
  component: BillingPage,
});

const fmt = (n: number, cur: string) =>
  new Intl.NumberFormat("fr-DZ").format(n / 100) + " " + cur;

const PLAN_ICONS: Record<string, typeof Sparkles> = {
  free: Sparkles,
  pro: Zap,
  max: Crown,
};

function BillingPage() {
  const { t, lang } = useI18n();
  const ar = lang === "ar";
  const qc = useQueryClient();
  const getMyPlanFn = useServerFn(getMyPlan);
  const listPlansFn = useServerFn(listPlans);
  const listPaymentsFn = useServerFn(listMyPayments);

  const myPlanQ = useQuery({ queryKey: ["my-plan"], queryFn: () => getMyPlanFn() });
  const plansQ = useQuery({ queryKey: ["plans"], queryFn: () => listPlansFn() });
  const paymentsQ = useQuery({ queryKey: ["my-payments"], queryFn: () => listPaymentsFn() });

  const [upgradeOpen, setUpgradeOpen] = useState<null | string>(null);

  const usage = myPlanQ.data?.usage;
  const plan = myPlanQ.data?.plan;
  const sub = myPlanQ.data?.subscription;

  const pct = (used: number, max: number | null | undefined) =>
    !max ? 0 : Math.min(100, Math.round((Number(used) / max) * 100));

  return (
    <div className="container mx-auto max-w-5xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-bold">{t("bill_title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("bill_subtitle")}
        </p>
      </div>

      {/* Current plan */}
      {plan && (
        <Card data-tour="billing-current">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                {t("bill_current_plan")}
                <Badge variant="default">{ar ? plan.name_ar ?? plan.name : plan.name}</Badge>
              </CardTitle>
              {sub?.current_period_end && (
                <p className="text-xs text-muted-foreground mt-1">
                  {t("bill_valid_until")}
                  {new Date(sub.current_period_end).toLocaleDateString(localeFor(lang))}
                </p>
              )}
            </div>
            <Button asChild variant="outline">
              <Link to="/profile">{t("bill_back_profile")}</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <QuotaRow
              label={t("bill_text_tokens")}
              used={Number(usage?.text_tokens_used ?? 0)}
              max={plan.text_tokens_monthly}
              pct={pct(Number(usage?.text_tokens_used ?? 0), plan.text_tokens_monthly)}
              ar={ar}
            />
            <QuotaRow
              label={t("bill_images")}
              used={usage?.image_count_used ?? 0}
              max={plan.image_count_monthly}
              pct={pct(usage?.image_count_used ?? 0, plan.image_count_monthly)}
              ar={ar}
            />
            <QuotaRow
              label={t("bill_video_seconds")}
              used={usage?.video_seconds_used ?? 0}
              max={plan.video_seconds_monthly}
              pct={pct(usage?.video_seconds_used ?? 0, plan.video_seconds_monthly)}
              ar={ar}
            />
          </CardContent>
        </Card>
      )}

      {/* Plans grid */}
      <div className="grid gap-4 md:grid-cols-3" data-tour="billing-plans">
        {(plansQ.data?.plans ?? []).map((p) => {
          const Icon = PLAN_ICONS[p.code] ?? Sparkles;
          const isCurrent = plan?.code === p.code;
          return (
            <Card key={p.code} className={isCurrent ? "border-primary" : ""}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Icon className="h-5 w-5 text-primary" />
                  {ar ? p.name_ar ?? p.name : p.name}
                </CardTitle>
                <p className="text-2xl font-bold">
                  {p.price_cents === 0 ? (t("bill_free")) : fmt(p.price_cents, p.currency)}
                  {p.price_cents > 0 && (
                    <span className="text-sm font-normal text-muted-foreground">
                      {t("bill_per_month")}
                    </span>
                  )}
                </p>
                {p.description && (
                  <p className="text-xs text-muted-foreground">
                    {ar ? p.description_ar ?? p.description : p.description}
                  </p>
                )}
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <FeatureLine ok label={`${p.text_tokens_monthly === null ? (t("bill_unlimited")) : new Intl.NumberFormat().format(p.text_tokens_monthly)} ${t("bill_tokens_month")}`} />
                <FeatureLine ok label={`${p.image_count_monthly === null ? (t("bill_unlimited")) : p.image_count_monthly} ${t("bill_images_month")}`} />
                <FeatureLine ok={p.video_seconds_monthly !== 0} label={`${p.video_seconds_monthly === null ? (t("bill_unlimited")) : p.video_seconds_monthly + " s"} ${t("bill_video_month")}`} />
                <FeatureLine ok label={`${p.max_storefronts === null ? (t("bill_unlimited_shops")) : p.max_storefronts + (t("bill_shops_suffix"))}`} />
                <FeatureLine ok label={`${p.allowed_models.length} ${t("bill_ai_models")}`} />
              </CardContent>
              <CardContent className="pt-0">
                {isCurrent ? (
                  <Button disabled className="w-full" variant="secondary">
                    {t("bill_plan_current")}
                  </Button>
                ) : p.code === "free" ? (
                  <Button disabled className="w-full" variant="outline">
                    {ar ? "—" : "—"}
                  </Button>
                ) : (
                  <Button className="w-full" onClick={() => setUpgradeOpen(p.code)}>
                    {t("common_choose")}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Payment history */}
      <Card data-tour="billing-history">
        <CardHeader>
          <CardTitle>{t("bill_history")}</CardTitle>
        </CardHeader>
        <CardContent>
          {(paymentsQ.data?.payments ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("bill_no_payments")}</p>
          ) : (
            <div className="space-y-2">
              {paymentsQ.data!.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded border p-3 text-sm">
                  <div>
                    <div className="font-medium">{p.plan_code.toUpperCase()} — {fmt(p.amount_cents, p.currency)}</div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(p.created_at).toLocaleString(localeFor(lang))} · {p.payment_method}
                    </div>
                  </div>
                  <Badge
                    variant={p.status === "approved" ? "default" : p.status === "rejected" ? "destructive" : "secondary"}
                  >
                    {p.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <UpgradeDialog
        planCode={upgradeOpen}
        onClose={() => setUpgradeOpen(null)}
        plans={plansQ.data?.plans ?? []}
        ar={ar}
        onDone={() => {
          qc.invalidateQueries({ queryKey: ["my-payments"] });
          qc.invalidateQueries({ queryKey: ["my-plan"] });
        }}
      />
    </div>
  );
}

function QuotaRow({ label, used, max, pct, ar }: { label: string; used: number; max: number | null | undefined; pct: number; ar: boolean }) {
  const { t } = useI18n();
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span>{label}</span>
        <span className="text-muted-foreground">
          {max === null || max === undefined
            ? (t("bill_unlimited"))
            : `${new Intl.NumberFormat().format(used)} / ${new Intl.NumberFormat().format(max)}`}
        </span>
      </div>
      <Progress value={max ? pct : 0} />
    </div>
  );
}

function FeatureLine({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className={`flex items-center gap-2 ${ok ? "" : "text-muted-foreground line-through"}`}>
      <Check className="h-4 w-4 text-primary" /> {label}
    </div>
  );
}

function UpgradeDialog({
  planCode,
  onClose,
  plans,
  ar,
  onDone,
}: {
  planCode: string | null;
  onClose: () => void;
  plans: Array<{ code: string; name: string; name_ar: string | null; price_cents: number; currency: string }>;
  ar: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const requestFn = useServerFn(requestPlanUpgrade);
  const uploadUrlFn = useServerFn(createProofUploadUrl);
  const [method, setMethod] = useState<"bank_transfer" | "on_site">("bank_transfer");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const plan = plans.find((p) => p.code === planCode);

  const submit = useMutation({
    mutationFn: async () => {
      let proofUrl: string | null = null;
      if (method === "bank_transfer" && file) {
        const ext = file.name.split(".").pop() || "jpg";
        const { url, path } = await uploadUrlFn({ data: { ext } });
        const up = await fetch(url, { method: "PUT", body: file, headers: { "content-type": file.type } });
        if (!up.ok) throw new Error("Upload échoué");
        proofUrl = `subscription-proofs:${path}`;
      }
      return requestFn({
        data: {
          planCode: planCode!,
          paymentMethod: method,
          proofUrl: proofUrl ? `https://placeholder/${proofUrl}` : null,
          notes: notes || undefined,
        },
      });
    },
    onSuccess: () => {
      toast.success(t("bill_request_sent"));
      onDone();
      onClose();
      setNotes("");
      setFile(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={!!planCode} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t("bill_upgrade_to")} {plan ? (ar ? plan.name_ar ?? plan.name : plan.name) : ""}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {plan && (
            <p className="text-sm">
              {t("bill_amount")}
              <strong>{fmt(plan.price_cents, plan.currency)}</strong> / {t("bill_month")}
            </p>
          )}
          <div>
            <Label>{t("tc_pay_method")}</Label>
            <Select value={method} onValueChange={(v) => setMethod(v as "bank_transfer" | "on_site")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="bank_transfer">{t("od_pay_transfer")}</SelectItem>
                <SelectItem value="on_site">{t("bill_on_site")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {method === "bank_transfer" && (
            <div>
              <Label>{t("bill_proof")}</Label>
              <Input type="file" accept="image/*,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </div>
          )}
          <div>
            <Label>{t("notes")}</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={() => submit.mutate()} disabled={submit.isPending}>
            {submit.isPending ? "..." : t("submit_request")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
