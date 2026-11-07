import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/lib/auth";
import {
  adminListPlans,
  adminUpsertPlan,
  adminListPayments,
  adminDecidePayment,
  getProofSignedUrl,
} from "@/lib/subscriptions.functions";
import { useI18n, fmt } from "@/lib/i18n";
import { paymentMethodLabel, statusLabel } from "@/lib/status-labels";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/plans")({
  component: AdminPlansPage,
});

type Plan = {
  code: string;
  name: string;
  name_ar: string | null;
  description: string | null;
  description_ar: string | null;
  price_cents: number;
  currency: string;
  text_tokens_monthly: number | null;
  image_count_monthly: number | null;
  video_seconds_monthly: number | null;
  max_storefronts: number | null;
  allowed_models: string[];
  active: boolean;
  sort_order: number;
};

function AdminPlansPage() {
  const { t, lang } = useI18n();
  const { isPlatformAdmin, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !isPlatformAdmin) navigate({ to: "/dashboard" });
  }, [loading, isPlatformAdmin, navigate]);

  const qc = useQueryClient();
  const listPlansFn = useServerFn(adminListPlans);
  const upsertFn = useServerFn(adminUpsertPlan);
  const listPayFn = useServerFn(adminListPayments);
  const decideFn = useServerFn(adminDecidePayment);
  const proofUrlFn = useServerFn(getProofSignedUrl);

  const plansQ = useQuery({ queryKey: ["admin-plans"], queryFn: () => listPlansFn() });
  const [payStatus, setPayStatus] = useState<"pending" | "approved" | "rejected" | "all">(
    "pending",
  );
  const payQ = useQuery({
    queryKey: ["admin-payments", payStatus],
    queryFn: () => listPayFn({ data: { status: payStatus } }),
  });

  const [editing, setEditing] = useState<Plan | null>(null);

  const upsert = useMutation({
    mutationFn: (p: Plan) => upsertFn({ data: p }),
    onSuccess: () => {
      toast.success(t("pl_saved"));
      qc.invalidateQueries({ queryKey: ["admin-plans"] });
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const decide = useMutation({
    mutationFn: (v: { paymentId: string; decision: "approved" | "rejected"; months: number }) =>
      decideFn({ data: v }),
    onSuccess: () => {
      toast.success(t("pl_updated"));
      qc.invalidateQueries({ queryKey: ["admin-payments"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const viewProof = async (path: string) => {
    try {
      const { url } = await proofUrlFn({ data: { path } });
      window.open(url, "_blank");
    } catch (e) {
      toast.error(String(e));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("adm_tile_plans")}</h1>

      <Tabs defaultValue="plans">
        <TabsList>
          <TabsTrigger value="plans">{t("pl_plans")}</TabsTrigger>
          <TabsTrigger value="payments">{t("nav_payments")}</TabsTrigger>
        </TabsList>

        <TabsContent value="plans" className="space-y-3">
          <div className="flex justify-end">
            <Button
              onClick={() =>
                setEditing({
                  code: "",
                  name: "",
                  name_ar: "",
                  description: "",
                  description_ar: "",
                  price_cents: 0,
                  currency: "DZD",
                  text_tokens_monthly: 10000,
                  image_count_monthly: 10,
                  video_seconds_monthly: 0,
                  max_storefronts: 1,
                  allowed_models: [],
                  active: true,
                  sort_order: 99,
                })
              }
            >
              {t("pl_new")}
            </Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {(plansQ.data?.plans ?? []).map((p) => (
              <Card key={p.code}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    {p.name}
                    <Badge variant={p.active ? "default" : "secondary"}>{p.code}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <div>
                    {t("pl_price_line")} {p.price_cents / 100} {p.currency}
                  </div>
                  <div>
                    {t("pl_tokens_line")} {p.text_tokens_monthly ?? "∞"}
                  </div>
                  <div>
                    {t("pl_images_line")} {p.image_count_monthly ?? "∞"}
                  </div>
                  <div>
                    {t("pl_video_line")} {p.video_seconds_monthly ?? "∞"}
                  </div>
                  <div>
                    {t("pl_shops_line")} {p.max_storefronts ?? "∞"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {fmt(t("plans_models_n"), { n: p.allowed_models.length })}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={() => setEditing(p as Plan)}
                  >
                    {t("sl_edit")}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="payments" className="space-y-3">
          <div className="flex gap-2">
            <Select value={payStatus} onValueChange={(v) => setPayStatus(v as typeof payStatus)}>
              <SelectTrigger aria-label={t("tx_status")} className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">{t("status_pending")}</SelectItem>
                <SelectItem value="approved">{t("pl_approved")}</SelectItem>
                <SelectItem value="rejected">{t("pl_rejected")}</SelectItem>
                <SelectItem value="all">{t("all")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            {(payQ.data?.payments ?? []).map((p) => (
              <Card key={p.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <div className="font-medium">
                      {p.plan_code.toUpperCase()} — {p.amount_cents / 100} {p.currency}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatDateTime(p.created_at, lang)} ·{" "}
                      {paymentMethodLabel(t, p.payment_method)}
                    </div>
                    {p.notes && <div className="text-xs mt-1">{p.notes}</div>}
                  </div>
                  <div className="flex gap-2">
                    {p.proof_url && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          viewProof(p.proof_url!.replace(/^.*subscription-proofs:/, ""))
                        }
                      >
                        {t("pl_view_proof")}
                      </Button>
                    )}
                    {p.status === "pending" ? (
                      <>
                        <Button
                          size="sm"
                          onClick={() =>
                            decide.mutate({ paymentId: p.id, decision: "approved", months: 1 })
                          }
                        >
                          {t("pl_approve_month")}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() =>
                            decide.mutate({ paymentId: p.id, decision: "rejected", months: 1 })
                          }
                        >
                          {t("common_reject")}
                        </Button>
                      </>
                    ) : (
                      <Badge variant={p.status === "approved" ? "default" : "destructive"}>
                        {statusLabel(t, p.status)}
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
            {(payQ.data?.payments ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">{t("bill_no_payments")}</p>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <PlanEditDialog
        plan={editing}
        onClose={() => setEditing(null)}
        onSave={(p) => upsert.mutate(p)}
      />
    </div>
  );
}

function PlanEditDialog({
  plan,
  onClose,
  onSave,
}: {
  plan: Plan | null;
  onClose: () => void;
  onSave: (p: Plan) => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<Plan | null>(plan);
  useEffect(() => setForm(plan), [plan]);
  if (!form) return null;

  const upd = (patch: Partial<Plan>) => setForm({ ...form, ...patch });

  return (
    <Dialog open={!!plan} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {t("plans_plan")} {form.code || t("ui_new")}
          </DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("rs_code")}</Label>
            <Input
              aria-label={t("rs_code")}
              value={form.code}
              onChange={(e) => upd({ code: e.target.value })}
            />
          </div>
          <div>
            <Label>{t("common_name")}</Label>
            <Input
              aria-label={t("common_name")}
              value={form.name}
              onChange={(e) => upd({ name: e.target.value })}
            />
          </div>
          <div>
            <Label>{t("pl_name_ar")}</Label>
            <Input
              aria-label={t("pl_name_ar")}
              value={form.name_ar ?? ""}
              onChange={(e) => upd({ name_ar: e.target.value })}
            />
          </div>
          <div>
            <Label>{t("pl_price_cents")}</Label>
            <Input
              aria-label={t("pl_price_cents")}
              type="number"
              value={form.price_cents}
              onChange={(e) => upd({ price_cents: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label>{t("pl_tokens_month")}</Label>
            <Input
              aria-label={t("pl_tokens_month")}
              type="number"
              value={form.text_tokens_monthly ?? ""}
              onChange={(e) =>
                upd({ text_tokens_monthly: e.target.value === "" ? null : Number(e.target.value) })
              }
            />
          </div>
          <div>
            <Label>{t("pl_images_month")}</Label>
            <Input
              aria-label={t("pl_images_month")}
              type="number"
              value={form.image_count_monthly ?? ""}
              onChange={(e) =>
                upd({ image_count_monthly: e.target.value === "" ? null : Number(e.target.value) })
              }
            />
          </div>
          <div>
            <Label>{t("pl_video_month")}</Label>
            <Input
              aria-label={t("pl_video_month")}
              type="number"
              value={form.video_seconds_monthly ?? ""}
              onChange={(e) =>
                upd({
                  video_seconds_monthly: e.target.value === "" ? null : Number(e.target.value),
                })
              }
            />
          </div>
          <div>
            <Label>{t("pl_shops_max")}</Label>
            <Input
              aria-label={t("pl_shops_max")}
              type="number"
              value={form.max_storefronts ?? ""}
              onChange={(e) =>
                upd({ max_storefronts: e.target.value === "" ? null : Number(e.target.value) })
              }
            />
          </div>
          <div className="col-span-2">
            <Label>{t("pl_models")}</Label>
            <textarea
              className="w-full rounded border p-2 text-sm font-mono"
              rows={4}
              value={form.allowed_models.join("\n")}
              onChange={(e) =>
                upd({
                  allowed_models: e.target.value
                    .split("\n")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button onClick={() => onSave(form)}>{t("save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
