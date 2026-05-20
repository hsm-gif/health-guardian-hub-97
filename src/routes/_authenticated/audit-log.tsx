import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, ScrollText } from "lucide-react";

export const Route = createFileRoute("/_authenticated/audit-log")({
  component: AuditLogPage,
});

type AuditEntry = {
  id: string;
  user_id: string | null;
  action: string;
  target_table: string | null;
  target_id: string | null;
  ip_address: string | null;
  payload: any;
  created_at: string;
};

function AuditLogPage() {
  const { dir } = useI18n();
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<AuditEntry[]>([]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("audit_log" as any)
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (!error && data) setEntries(data as any);
      setLoading(false);
    })();
  }, []);

  const actionVariant = (a: string): "default" | "secondary" | "destructive" => {
    if (a.startsWith("DELETE")) return "destructive";
    if (a.startsWith("INSERT")) return "default";
    return "secondary";
  };

  return (
    <div className="container mx-auto max-w-5xl py-8 px-4 space-y-6" dir={dir}>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <ScrollText className="h-7 w-7 text-primary" />
          Journal d'audit
        </h1>
        <Button variant="outline" asChild>
          <Link to="/security">Retour à la sécurité</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>200 dernières actions</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
            </div>
          ) : entries.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Aucune action enregistrée pour l'instant.
            </p>
          ) : (
            <div className="space-y-2">
              {entries.map((e) => (
                <div
                  key={e.id}
                  className="border rounded-lg p-3 flex items-start gap-3 hover:bg-muted/40 transition"
                >
                  <Badge variant={actionVariant(e.action)} className="font-mono text-xs">
                    {e.action}
                  </Badge>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm">
                      {e.target_table && (
                        <span className="font-medium">{e.target_table}</span>
                      )}
                      {e.target_id && (
                        <span className="text-muted-foreground ml-2 font-mono text-xs">
                          #{e.target_id.slice(0, 8)}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {new Date(e.created_at).toLocaleString("fr-FR")}
                      {e.ip_address && <span className="ml-2">· {e.ip_address}</span>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
