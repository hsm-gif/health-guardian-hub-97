import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { generateAccountingExport } from "@/lib/accounting-export.functions";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/clinic/accounting-export")({
  component: AccExportPage,
});

function AccExportPage() {
  const { t } = useI18n();
  const fn = useServerFn(generateAccountingExport);
  const [clinicId, setClinicId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [format, setFormat] = useState<"fec" | "sage_pnm" | "ciel_ximport">("fec");
  const [result, setResult] = useState<string>("");

  const run = async () => {
    const r = await fn({
      data: { clinic_id: clinicId, period_start: from, period_end: to, format },
    });
    setResult(r.content);
  };
  const download = () => {
    const blob = new Blob([result], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `export-${format}-${from}_${to}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container mx-auto py-6 space-y-4 max-w-3xl">
      <h1 className="text-2xl font-semibold">{t("ae_title")}</h1>
      <Card className="p-4 space-y-3">
        <Input
          placeholder={t("ae_clinic_id")}
          value={clinicId}
          onChange={(e) => setClinicId(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2">
          <Input
            aria-label={t("common_from")}
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <Input
            aria-label={t("common_to")}
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
        <Select value={format} onValueChange={(v) => setFormat(v as any)}>
          <SelectTrigger aria-label={t("acc_format")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="fec">{t("ae_fec")}</SelectItem>
            <SelectItem value="sage_pnm">{t("acc_sage")}</SelectItem>
            <SelectItem value="ciel_ximport">{t("acc_ciel")}</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex gap-2">
          <Button onClick={run}>{t("common_generate")}</Button>
          {result && (
            <Button variant="outline" onClick={download}>
              {t("download")}
            </Button>
          )}
        </div>
      </Card>
      {result && (
        <Card className="p-4">
          <pre className="text-xs overflow-auto max-h-96">{result.slice(0, 4000)}</pre>
        </Card>
      )}
    </div>
  );
}
