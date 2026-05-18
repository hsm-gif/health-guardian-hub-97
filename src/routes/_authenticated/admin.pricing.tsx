import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Save, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/pricing")({
  component: AdminPricingPage,
});

const SERVICE_TYPES = [
  "clinic_visit",
  "home_visit",
  "sample_collection",
  "ambulance_regular",
  "ambulance_emergency",
] as const;

type Rule = {
  service_type: string;
  base_fee: number;
  fee_per_km: number;
  fee_per_minute: number;
  emergency_multiplier: number;
  currency: string;
  active: boolean;
};

export function AdminPricingPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [rules, setRules] = useState<Record<string, Rule>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const { data = [] } = useQuery({
    queryKey: ["admin-pricing"],
    queryFn: async () => {
      const { data } = await supabase.from("pricing_rules").select("*");
      return data ?? [];
    },
  });

  useEffect(() => {
    const map: Record<string, Rule> = {};
    for (const st of SERVICE_TYPES) {
      const existing = data.find((r: any) => r.service_type === st);
      map[st] = existing ?? {
        service_type: st,
        base_fee: 0,
        fee_per_km: 0,
        fee_per_minute: 0,
        emergency_multiplier: 1,
        currency: "DZD",
        active: true,
      };
    }
    setRules(map);
  }, [data]);

  const update = (st: string, patch: Partial<Rule>) =>
    setRules((r) => ({ ...r, [st]: { ...r[st], ...patch } }));

  const save = async (st: string) => {
    setSaving(st);
    const { error } = await supabase
      .from("pricing_rules")
      .upsert(rules[st], { onConflict: "service_type" });
    setSaving(null);
    if (error) return toast.error(error.message);
    toast.success(t("saved"));
    qc.invalidateQueries({ queryKey: ["admin-pricing"] });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <DollarSign className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">{t("manage_pricing")}</h1>
      </div>

      <div className="grid gap-4">
        {SERVICE_TYPES.map((st) => {
          const r = rules[st];
          if (!r) return null;
          return (
            <Card key={st} className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">{t(`service_${st}` as any)}</h3>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {r.active ? t("active") : t("inactive")}
                  </span>
                  <Switch
                    checked={r.active}
                    onCheckedChange={(v) => update(st, { active: v })}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <Label className="text-xs">{t("base_fee")}</Label>
                  <Input
                    type="number"
                    value={r.base_fee}
                    onChange={(e) =>
                      update(st, { base_fee: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">{t("fee_per_km")}</Label>
                  <Input
                    type="number"
                    value={r.fee_per_km}
                    onChange={(e) =>
                      update(st, { fee_per_km: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">{t("fee_per_minute")}</Label>
                  <Input
                    type="number"
                    value={r.fee_per_minute}
                    onChange={(e) =>
                      update(st, { fee_per_minute: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">{t("emergency_multiplier")}</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={r.emergency_multiplier}
                    onChange={(e) =>
                      update(st, {
                        emergency_multiplier: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">{t("currency")}</Label>
                  <Input
                    value={r.currency}
                    onChange={(e) => update(st, { currency: e.target.value })}
                  />
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => save(st)}
                disabled={saving === st}
              >
                <Save className="h-4 w-4" /> {t("save")}
              </Button>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
