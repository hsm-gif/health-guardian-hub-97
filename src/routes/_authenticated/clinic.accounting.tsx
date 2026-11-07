import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  getAccountingSettings,
  upsertAccountingSettings,
  previewExport,
  runExport,
  listExports,
  getExportContent,
} from "@/lib/accounting.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { useI18n, fmt, errorText } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/clinic/accounting")({
  component: AccountingPage,
  head: () => ({ meta: [{ title: "Comptabilité" }] }),
});

function download(name: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const DEFAULTS = {
  journal_code_sales: "VT",
  journal_code_cash: "CA",
  account_sales: "7060000",
  account_vat: "4457100",
  account_cash: "5300000",
  account_bank: "5121000",
  account_customer: "4110000",
  vat_rate_default: 0,
  currency: "MAD",
  fiscal_year_start_month: 1,
};

function AccountingPage() {
  const { t } = useI18n();
  const [clinicId, setClinicId] = useState<string | null>(null);
  const [s, setS] = useState<any>(DEFAULTS);
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 8) + "01";
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);
  const [format, setFormat] = useState<
    "csv_generic" | "sage_pnm" | "ciel_ximport" | "fec" | "json"
  >("csv_generic");
  const qc = useQueryClient();
  const fGet = useServerFn(getAccountingSettings);
  const fSet = useServerFn(upsertAccountingSettings);
  const fPreview = useServerFn(previewExport);
  const fRun = useServerFn(runExport);
  const fList = useServerFn(listExports);
  const fContent = useServerFn(getExportContent);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { data } = await supabase
        .from("clinics")
        .select("id")
        .eq("owner_id", u.user.id)
        .maybeSingle();
      if (data) setClinicId(data.id);
    })();
  }, []);

  useEffect(() => {
    if (!clinicId) return;
    fGet({ data: { clinicId } }).then((r) => {
      if (r.settings) setS({ ...DEFAULTS, ...r.settings });
    });
  }, [clinicId]);

  const preview = useQuery({
    queryKey: ["acct-preview", clinicId, from, to],
    queryFn: () => fPreview({ data: { clinicId: clinicId!, from, to } }),
    enabled: !!clinicId,
  });
  const exports = useQuery({
    queryKey: ["acct-exports", clinicId],
    queryFn: () => fList({ data: { clinicId: clinicId! } }),
    enabled: !!clinicId,
  });

  async function save() {
    if (!clinicId) return;
    try {
      await fSet({
        data: {
          clinicId,
          ...s,
          vat_rate_default: Number(s.vat_rate_default),
          fiscal_year_start_month: Number(s.fiscal_year_start_month),
        },
      });
      toast.success(t("acc_settings_saved"));
    } catch (e) {
      toast.error(errorText(e, t));
    }
  }
  async function doExport() {
    if (!clinicId) return;
    try {
      const r = await fRun({ data: { clinicId, from, to, format } });
      download(r.fileName, r.content);
      qc.invalidateQueries({ queryKey: ["acct-exports"] });
      toast.success(t("acc_export_done"));
    } catch (e) {
      toast.error(errorText(e, t));
    }
  }

  return (
    <div className="container mx-auto py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t("nav_accounting")}</h1>
        <p className="text-muted-foreground mt-1">{t("acc_subtitle")}</p>
      </div>
      {!clinicId && <p className="text-muted-foreground">{t("acc_no_clinic")}</p>}
      {clinicId && (
        <Tabs defaultValue="export">
          <TabsList>
            <TabsTrigger value="export">{t("common_export")}</TabsTrigger>
            <TabsTrigger value="settings">{t("settings")}</TabsTrigger>
            <TabsTrigger value="history">{t("common_history")}</TabsTrigger>
          </TabsList>

          <TabsContent value="export">
            <Card>
              <CardHeader>
                <CardTitle>{t("acc_new_export")}</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <Label>{t("common_from")}</Label>
                  <Input
                    aria-label={t("common_from")}
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </div>
                <div>
                  <Label>{t("common_to")}</Label>
                  <Input
                    aria-label={t("common_to")}
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </div>
                <div>
                  <Label>{t("acc_format")}</Label>
                  <Select value={format} onValueChange={(v) => setFormat(v as any)}>
                    <SelectTrigger aria-label={t("acc_format")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="csv_generic">{t("acc_csv_generic")}</SelectItem>
                      <SelectItem value="fec">FEC</SelectItem>
                      <SelectItem value="sage_pnm">{t("acc_sage")}</SelectItem>
                      <SelectItem value="ciel_ximport">{t("acc_ciel")}</SelectItem>
                      <SelectItem value="json">JSON</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button onClick={doExport} className="w-full">
                    {t("acc_generate_download")}
                  </Button>
                </div>
                <div className="md:col-span-4 text-sm text-muted-foreground">
                  {t("acc_preview")} {fmt(t("acc_lines_n"), { n: preview.data?.count ?? 0 })} ·{" "}
                  {t("acc_debit")} {preview.data?.totalDebit?.toFixed(2) ?? 0} · {t("acc_credit")}{" "}
                  {preview.data?.totalCredit?.toFixed(2) ?? 0}
                </div>
                <div className="md:col-span-4 max-h-96 overflow-auto border rounded">
                  <table className="w-full text-xs">
                    <thead className="bg-muted sticky top-0">
                      <tr>
                        <th className="text-start p-1">{t("date")}</th>
                        <th className="text-start p-1">{t("acc_journal")}</th>
                        <th className="text-start p-1">{t("acc_account")}</th>
                        <th className="text-start p-1">{t("common_label")}</th>
                        <th className="text-end p-1">{t("acc_debit")}</th>
                        <th className="text-end p-1">{t("acc_credit")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(preview.data?.entries ?? []).map((e: any, i: number) => (
                        <tr key={i} className="border-b">
                          <td className="p-1">{e.date}</td>
                          <td className="p-1">{e.journal}</td>
                          <td className="p-1">{e.account}</td>
                          <td className="p-1">{e.label}</td>
                          <td className="p-1 text-end">{e.debit > 0 ? e.debit.toFixed(2) : ""}</td>
                          <td className="p-1 text-end">
                            {e.credit > 0 ? e.credit.toFixed(2) : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="settings">
            <Card>
              <CardHeader>
                <CardTitle>{t("acc_settings_title")}</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  ["journal_code_sales", "Journal ventes"],
                  ["journal_code_cash", "Journal caisse"],
                  ["account_sales", "Compte ventes"],
                  ["account_vat", "Compte TVA"],
                  ["account_cash", "Compte caisse"],
                  ["account_bank", "Compte banque"],
                  ["account_customer", "Compte client"],
                  ["currency", "Devise"],
                ].map(([k, l]) => (
                  <div key={k}>
                    <Label>{l}</Label>
                    <Input
                      aria-label={l}
                      value={s[k] ?? ""}
                      onChange={(e) => setS({ ...s, [k]: e.target.value })}
                    />
                  </div>
                ))}
                <div>
                  <Label>{t("acc_default_vat")}</Label>
                  <Input
                    aria-label={t("acc_default_vat")}
                    type="number"
                    step="0.01"
                    value={s.vat_rate_default}
                    onChange={(e) => setS({ ...s, vat_rate_default: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("acc_fiscal_start")}</Label>
                  <Input
                    aria-label={t("acc_fiscal_start")}
                    type="number"
                    min={1}
                    max={12}
                    value={s.fiscal_year_start_month}
                    onChange={(e) => setS({ ...s, fiscal_year_start_month: e.target.value })}
                  />
                </div>
                <div className="md:col-span-3">
                  <Button onClick={save}>{t("save")}</Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="history">
            <Card>
              <CardHeader>
                <CardTitle>{t("acc_previous_exports")}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 text-sm">
                  {(exports.data?.exports ?? []).map((x) => (
                    <div key={x.id} className="flex justify-between items-center border-b py-2">
                      <div>
                        <div className="font-medium">{x.file_name}</div>
                        <div className="text-xs text-muted-foreground">
                          {x.period_start} → {x.period_end} ·{" "}
                          {fmt(t("acc_lines_n"), { n: x.rows_count })} ·{" "}
                          {Number(x.total_amount).toFixed(2)}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const r = await fContent({ data: { id: x.id } });
                          download(r.fileName, r.content || "");
                        }}
                      >
                        {t("download")}
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
