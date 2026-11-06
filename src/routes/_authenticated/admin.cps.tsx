import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, IdCard } from "lucide-react";
import { listPendingCpsCards, verifyCpsCard } from "@/lib/cps.functions";
import { useI18n, fmt, errorText } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";

export const Route = createFileRoute("/_authenticated/admin/cps")({
  component: AdminCpsPage,
});

function AdminCpsPage() {
  const { t } = useI18n();
  const fetchList = useServerFn(listPendingCpsCards);
  const verify = useServerFn(verifyCpsCard);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<any[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchList({});
      setRows(data);
    } catch (e) {
      toast.error(errorText(e, t));
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const act = async (id: string, status: "verified" | "rejected" | "revoked") => {
    setBusy(id);
    try {
      await verify({ data: { id, status, notes: notes[id] } });
      toast.success(t("cps_updated"));
      await load();
    } catch (e) {
      toast.error(errorText(e, t));
    }
    setBusy(null);
  };

  return (
    <div className="container mx-auto max-w-5xl py-8 px-4 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <IdCard className="h-7 w-7 text-primary" />
          {t("cps_title")}
        </h1>
        <Button asChild variant="outline">
          <Link to="/admin">{t("adm_back")}</Link>
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> {t("loading")}
        </div>
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground">{t("cps_none")}</p>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <Card key={r.id}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between text-base">
                  <span>{fmt(t("cps_rpps"), { rpps: r.rpps })}</span>
                  <Badge
                    variant={
                      r.status === "verified"
                        ? "default"
                        : r.status === "rejected" || r.status === "revoked"
                          ? "destructive"
                          : "secondary"
                    }
                  >
                    {statusLabel(t, r.status)}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-muted-foreground">{t("cps_serial")}</span> {r.cps_serial}
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t("cps_issuer")}</span>{" "}
                    {r.issuer ?? "—"}
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t("cps_valid_from")}</span>{" "}
                    {r.valid_from ?? "—"}
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t("cps_valid_to")}</span>{" "}
                    {r.valid_to ?? "—"}
                  </div>
                </div>
                {r.certificate_pem && (
                  <details>
                    <summary className="cursor-pointer text-xs text-muted-foreground">
                      {t("cps_certificate")}
                    </summary>
                    <pre className="mt-2 text-xs font-mono bg-muted p-2 rounded overflow-x-auto max-h-40">
                      {r.certificate_pem}
                    </pre>
                  </details>
                )}
                <Textarea
                  placeholder={t("cps_notes_ph")}
                  value={notes[r.id] ?? r.verification_notes ?? ""}
                  onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
                  rows={2}
                />
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => act(r.id, "verified")} disabled={busy === r.id}>
                    {t("cps_validate")}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => act(r.id, "rejected")}
                    disabled={busy === r.id}
                  >
                    {t("common_reject")}
                  </Button>
                  {r.status === "verified" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => act(r.id, "revoked")}
                      disabled={busy === r.id}
                    >
                      {t("common_revoke")}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
