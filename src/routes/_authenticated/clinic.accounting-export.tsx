import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { generateAccountingExport } from "@/lib/accounting-export.functions";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/clinic/accounting-export")({ component: AccExportPage });

function AccExportPage() {
  const fn = useServerFn(generateAccountingExport);
  const [clinicId, setClinicId] = useState("");
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [format, setFormat] = useState<"fec" | "sage_pnm" | "ciel_ximport">("fec");
  const [result, setResult] = useState<string>("");

  const run = async () => {
    const r = await fn({ data: { clinic_id: clinicId, period_start: from, period_end: to, format } });
    setResult(r.content);
  };
  const download = () => {
    const blob = new Blob([result], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `export-${format}-${from}_${to}.txt`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container mx-auto py-6 space-y-4 max-w-3xl">
      <h1 className="text-2xl font-semibold">Export comptabilité</h1>
      <Card className="p-4 space-y-3">
        <Input placeholder="Clinic ID (UUID)" value={clinicId} onChange={(e) => setClinicId(e.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <Select value={format} onValueChange={(v) => setFormat(v as any)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="fec">FEC (France)</SelectItem>
            <SelectItem value="sage_pnm">Sage PNM</SelectItem>
            <SelectItem value="ciel_ximport">Ciel XIMPORT</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex gap-2">
          <Button onClick={run}>Générer</Button>
          {result && <Button variant="outline" onClick={download}>Télécharger</Button>}
        </div>
      </Card>
      {result && (
        <Card className="p-4"><pre className="text-xs overflow-auto max-h-96">{result.slice(0, 4000)}</pre></Card>
      )}
    </div>
  );
}
