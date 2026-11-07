import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MessageSquareText, ShieldCheck, Loader2 } from "lucide-react";
import { useI18n, fmt } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/sms")({
  component: AdminSmsPage,
});

type Row = {
  id: string;
  clinic_id: string;
  status: "pending" | "active" | "suspended" | "rejected";
  billing_mode: "per_message" | "subscription";
  monthly_quota: number;
  used_this_month: number;
  unit_cost: number;
  currency: string;
  sender_name: string | null;
  requested_at: string;
  approved_at: string | null;
  clinic?: { name: string; slug: string } | null;
};

function AdminSmsPage() {
  const { t } = useI18n();
  const { isPlatformAdmin, loading: authLoading, user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !isPlatformAdmin) navigate({ to: "/dashboard" });
  }, [authLoading, isPlatformAdmin, navigate]);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from("clinic_sms_settings")
      .select("*")
      .order("requested_at", { ascending: false });
    const list = (data as Row[]) ?? [];
    const ids = [...new Set(list.map((r) => r.clinic_id))];
    if (ids.length) {
      const { data: cs } = await supabase.from("clinics").select("id,name,slug").in("id", ids);
      const map = new Map((cs ?? []).map((c) => [c.id, c]));
      list.forEach((r) => {
        r.clinic = map.get(r.clinic_id) || null;
      });
    }
    setRows(list);
    setLoading(false);
  }

  async function decide(row: Row, status: Row["status"], patch: Partial<Row> = {}) {
    const { error } = await (supabase as any)
      .from("clinic_sms_settings")
      .update({
        status,
        approved_by: user?.id,
        approved_at: new Date().toISOString(),
        ...patch,
      })
      .eq("id", row.id);
    if (error) return toast.error(error.message);
    toast.success(t("asms_updated"));
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <MessageSquareText className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">{t("asms_title")}</h1>
          <p className="text-sm text-muted-foreground">{t("asms_desc")}</p>
        </div>
      </div>

      {loading ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : (
        <div className="grid gap-3">
          {rows.length === 0 && <p className="text-sm text-muted-foreground">{t("vr_none")}</p>}
          {rows.map((r) => (
            <SmsRow key={r.id} row={r} onDecide={decide} />
          ))}
        </div>
      )}
    </div>
  );
}

function SmsRow({
  row,
  onDecide,
}: {
  row: Row;
  onDecide: (r: Row, s: Row["status"], p?: Partial<Row>) => void;
}) {
  const { t, lang } = useI18n();
  const [quota, setQuota] = useState(row.monthly_quota || 200);
  const [unitCost, setUnitCost] = useState(row.unit_cost || 8);
  const [billing, setBilling] = useState(row.billing_mode);

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-semibold">{row.clinic?.name || row.clinic_id}</p>
            <p className="text-xs text-muted-foreground">
              {fmt(t("asms_requested"), { date: formatDateTime(row.requested_at, lang) })} •{" "}
              {t("asms_sender")} <strong>{row.sender_name || "—"}</strong>
            </p>
            <p className="text-xs text-muted-foreground">
              {fmt(t("asms_used"), { used: row.used_this_month, quota: row.monthly_quota })}
            </p>
          </div>
          <Badge
            variant={
              row.status === "active"
                ? "default"
                : row.status === "pending"
                  ? "outline"
                  : "destructive"
            }
          >
            {statusLabel(t, row.status)}
          </Badge>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div>
            <Label className="text-xs">{t("asms_quota")}</Label>
            <Input
              aria-label={t("asms_quota")}
              type="number"
              value={quota}
              onChange={(e) => setQuota(Number(e.target.value))}
            />
          </div>
          <div>
            <Label className="text-xs">{t("unit_price")}</Label>
            <Input
              aria-label={t("unit_price")}
              type="number"
              value={unitCost}
              onChange={(e) => setUnitCost(Number(e.target.value))}
            />
          </div>
          <div>
            <Label className="text-xs">{t("asms_billing")}</Label>
            <Select value={billing} onValueChange={(v) => setBilling(v as Row["billing_mode"])}>
              <SelectTrigger aria-label={t("asms_billing")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="per_message">{t("sms_per_message")}</SelectItem>
                <SelectItem value="subscription">{t("sms_subscription")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() =>
              onDecide(row, "active", {
                monthly_quota: quota,
                unit_cost: unitCost,
                billing_mode: billing,
              })
            }
          >
            <ShieldCheck className="h-4 w-4" /> {t("approve")}
          </Button>
          {row.status !== "suspended" && (
            <Button size="sm" variant="outline" onClick={() => onDecide(row, "suspended")}>
              {t("dr_suspend")}
            </Button>
          )}
          {row.status !== "rejected" && (
            <Button size="sm" variant="destructive" onClick={() => onDecide(row, "rejected")}>
              {t("reject")}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
