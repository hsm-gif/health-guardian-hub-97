import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Calendar, Trash2 } from "lucide-react";
import { listMyCalendarLinks, startCalendarOAuth, disconnectCalendar } from "@/lib/calendar-sync.functions";

export const Route = createFileRoute("/_authenticated/settings/calendar")({
  component: CalendarSettings,
});

function CalendarSettings() {
  const fetchList = useServerFn(listMyCalendarLinks);
  const startOAuth = useServerFn(startCalendarOAuth);
  const disconnect = useServerFn(disconnectCalendar);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try { setRows(await fetchList({})); } catch (e: any) { toast.error(e.message); }
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const connect = async (provider: "google" | "microsoft") => {
    try {
      const r = await startOAuth({ data: { provider, redirectTo: window.location.href } });
      if (!r.configured) {
        toast.info(`OAuth ${provider} pas encore configuré. Les identifiants seront saisis ultérieurement.`);
        return;
      }
      window.location.href = r.url;
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="container mx-auto max-w-3xl py-8 px-4 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold flex items-center gap-2"><Calendar className="h-7 w-7 text-primary" /> Synchronisation calendrier</h1>
        <Button asChild variant="outline"><Link to="/dashboard">Retour</Link></Button>
      </div>

      <Card>
        <CardHeader><CardTitle>Connecter un compte</CardTitle></CardHeader>
        <CardContent className="flex gap-2">
          <Button onClick={() => connect("google")}>Connecter Google Calendar</Button>
          <Button onClick={() => connect("microsoft")} variant="outline">Connecter Outlook</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Comptes connectés</CardTitle></CardHeader>
        <CardContent>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun calendrier connecté.</p>
          ) : (
            <div className="space-y-2">
              {rows.map((r) => (
                <div key={r.id} className="flex items-center justify-between border rounded-md p-3">
                  <div className="space-y-1">
                    <p className="font-medium capitalize">{r.provider} <Badge variant="secondary" className="ml-2">{r.account_email ?? "compte lié"}</Badge></p>
                    <p className="text-xs text-muted-foreground">
                      {r.last_synced_at ? `Synchronisé ${new Date(r.last_synced_at).toLocaleString()}` : "Pas encore synchronisé"}
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={async () => { await disconnect({ data: { id: r.id } }); toast.success("Déconnecté"); load(); }}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
