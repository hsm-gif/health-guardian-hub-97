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
  const { lang } = useI18n();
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
        <h1 className="text-2xl font-bold">{ar ? "اشتراكي والحصص" : "Mon abonnement & quotas"}</h1>
        <p className="text-sm text-muted-foreground">
          {ar
            ? "تحكم في استخدامك للذكاء الاصطناعي. مستوحى من المنصات العالمية (ChatGPT، Midjourney، Runway، Claude)."
            : "Contrôlez votre consommation IA. Inspiré des leaders mondiaux (ChatGPT, Midjourney, Runway, Claude)."}
        </p>
      </div>

      {/* Current plan */}
      {plan && (
        <Card data-tour="billing-current">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                {ar ? "خطتي الحالية" : "Mon plan actuel"}
                <Badge variant="default">{ar ? plan.name_ar ?? plan.name : plan.name}</Badge>
              </CardTitle>
              {sub?.current_period_end && (
                <p className="text-xs text-muted-foreground mt-1">
                  {ar ? "ينتهي في " : "Valide jusqu'au "}
                  {new Date(sub.current_period_end).toLocaleDateString(ar ? "ar-DZ" : "fr-DZ")}
                </p>
              )}
            </div>
            <Button asChild variant="outline">
              <Link to="/profile">{ar ? "العودة للملف" : "Retour au profil"}</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <QuotaRow
              label={ar ? "الرموز النصية (IA)" : "Tokens texte (IA)"}
              used={Number(usage?.text_tokens_used ?? 0)}
              max={plan.text_tokens_monthly}
              pct={pct(Number(usage?.text_tokens_used ?? 0), plan.text_tokens_monthly)}
              ar={ar}
            />
            <QuotaRow
              label={ar ? "الصور المولدة" : "Images générées"}
              used={usage?.image_count_used ?? 0}
              max={plan.image_count_monthly}
              pct={pct(usage?.image_count_used ?? 0, plan.image_count_monthly)}
              ar={ar}
            />
            <QuotaRow
              label={ar ? "ثواني الفيديو" : "Secondes vidéo IA"}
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
                  {p.price_cents === 0 ? (ar ? "مجاني" : "Gratuit") : fmt(p.price_cents, p.currency)}
                  {p.price_cents > 0 && (
                    <span className="text-sm font-normal text-muted-foreground">
                      {ar ? "/شهر" : "/mois"}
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
                <FeatureLine ok label={`${p.text_tokens_monthly === null ? (ar ? "غير محدود" : "Illimité") : new Intl.NumberFormat().format(p.text_tokens_monthly)} ${ar ? "رمز نصي/شهر" : "tokens texte/mois"}`} />
                <FeatureLine ok label={`${p.image_count_monthly === null ? (ar ? "غير محدود" : "Illimité") : p.image_count_monthly} ${ar ? "صورة/شهر" : "images/mois"}`} />
                <FeatureLine ok={p.video_seconds_monthly !== 0} label={`${p.video_seconds_monthly === null ? (ar ? "غير محدود" : "Illimité") : p.video_seconds_monthly + " s"} ${ar ? "فيديو/شهر" : "vidéo/mois"}`} />
                <FeatureLine ok label={`${p.max_storefronts === null ? (ar ? "متاجر غير محدودة" : "Boutiques illimitées") : p.max_storefronts + (ar ? " متجر" : " boutiques")}`} />
                <FeatureLine ok label={`${p.allowed_models.length} ${ar ? "نماذج ذكاء اصطناعي" : "modèles IA"}`} />
              </CardContent>
              <CardContent className="pt-0">
                {isCurrent ? (
                  <Button disabled className="w-full" variant="secondary">
                    {ar ? "خطتك الحالية" : "Plan actuel"}
                  </Button>
                ) : p.code === "free" ? (
                  <Button disabled className="w-full" variant="outline">
                    {ar ? "—" : "—"}
                  </Button>
                ) : (
                  <Button className="w-full" onClick={() => setUpgradeOpen(p.code)}>
                    {ar ? "اختر" : "Choisir"}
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
          <CardTitle>{ar ? "سجل المدفوعات" : "Historique des paiements"}</CardTitle>
        </CardHeader>
        <CardContent>
          {(paymentsQ.data?.payments ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{ar ? "لا توجد مدفوعات" : "Aucun paiement"}</p>
          ) : (
            <div className="space-y-2">
              {paymentsQ.data!.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded border p-3 text-sm">
                  <div>
                    <div className="font-medium">{p.plan_code.toUpperCase()} — {fmt(p.amount_cents, p.currency)}</div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(p.created_at).toLocaleString(ar ? "ar-DZ" : "fr-DZ")} · {p.payment_method}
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
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span>{label}</span>
        <span className="text-muted-foreground">
          {max === null || max === undefined
            ? (ar ? "غير محدود" : "Illimité")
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
      toast.success(ar ? "تم إرسال الطلب، في انتظار الموافقة" : "Demande envoyée, en attente de validation admin");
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
            {ar ? "ترقية إلى" : "Passer à"} {plan ? (ar ? plan.name_ar ?? plan.name : plan.name) : ""}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {plan && (
            <p className="text-sm">
              {ar ? "المبلغ: " : "Montant : "}
              <strong>{fmt(plan.price_cents, plan.currency)}</strong> / {ar ? "شهر" : "mois"}
            </p>
          )}
          <div>
            <Label>{ar ? "طريقة الدفع" : "Méthode de paiement"}</Label>
            <Select value={method} onValueChange={(v) => setMethod(v as "bank_transfer" | "on_site")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="bank_transfer">{ar ? "تحويل بنكي" : "Virement bancaire"}</SelectItem>
                <SelectItem value="on_site">{ar ? "في المكان" : "Sur place"}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {method === "bank_transfer" && (
            <div>
              <Label>{ar ? "إثبات الدفع (صورة)" : "Preuve de virement (image)"}</Label>
              <Input type="file" accept="image/*,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </div>
          )}
          <div>
            <Label>{ar ? "ملاحظات" : "Notes"}</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{ar ? "إلغاء" : "Annuler"}</Button>
          <Button onClick={() => submit.mutate()} disabled={submit.isPending}>
            {submit.isPending ? "..." : ar ? "إرسال الطلب" : "Envoyer la demande"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
