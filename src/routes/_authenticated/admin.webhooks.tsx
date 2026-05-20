import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, Webhook, Trash2, Send } from "lucide-react";
import {
  createWebhookEndpoint,
  listWebhookEndpoints,
  deleteWebhookEndpoint,
  testWebhookEndpoint,
} from "@/lib/webhooks.functions";

export const Route = createFileRoute("/_authenticated/admin/webhooks")({
  component: AdminWebhooks,
});

const EVENTS = [
  "appointment.created",
  "appointment.updated",
  "appointment.cancelled",
  "order.created",
  "order.paid",
  "invoice.issued",
  "patient.created",
] as const;

function AdminWebhooks() {
  const fetchList = useServerFn(listWebhookEndpoints);
  const createFn = useServerFn(createWebhookEndpoint);
  const deleteFn = useServerFn(deleteWebhookEndpoint);
  const testFn = useServerFn(testWebhookEndpoint);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try { const r = await fetchList({}); setRows(r.endpoints); } catch (e: any) { toast.error(e.message); }
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const toggle = (e: string) => setEvents((p) => (p.includes(e) ? p.filter((x) => x !== e) : [...p, e]));

  const submit = async () => {
    if (!url || events.length === 0) { toast.error("URL et au moins un événement requis."); return; }
    setBusy(true);
    try {
      await createFn({ data: { url, events: events as any } });
      setUrl(""); setEvents([]);
      toast.success("Endpoint créé");
      load();
    } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };

  return (
    <div className="container mx-auto max-w-5xl py-8 px-4 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold flex items-center gap-2"><Webhook className="h-7 w-7 text-primary" /> Webhooks</h1>
        <Button asChild variant="outline"><Link to="/admin">Retour admin</Link></Button>
      </div>

      <Card>
        <CardHeader><CardTitle>Nouvel endpoint</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>URL</Label>
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/webhook" />
          </div>
          <div className="space-y-1.5">
            <Label>Événements</Label>
            <div className="flex flex-wrap gap-2">
              {EVENTS.map((e) => (
                <Badge key={e} variant={events.includes(e) ? "default" : "outline"} onClick={() => toggle(e)} className="cursor-pointer">
                  {e}
                </Badge>
              ))}
            </div>
          </div>
          <Button onClick={submit} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />} Créer
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Endpoints</CardTitle></CardHeader>
        <CardContent>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun endpoint.</p>
          ) : (
            <div className="space-y-2">
              {rows.map((r) => (
                <div key={r.id} className="flex items-center justify-between border rounded-md p-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <p className="font-medium truncate">{r.url}</p>
                    <p className="text-xs text-muted-foreground">events: {(r.events ?? []).join(", ")}</p>
                    <p className="text-xs text-muted-foreground">secret: <code className="text-xs">{r.secret?.slice(0, 16)}…</code></p>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={async () => { await testFn({ data: { id: r.id } }); toast.success("Test envoyé"); }}>
                      <Send className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={async () => { await deleteFn({ data: { id: r.id } }); toast.success("Supprimé"); load(); }}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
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
