import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { clockIn, clockOut, getOpenEntry, listMyEntries, listClinicEntries, monthlyHoursReport, submitLeave, listLeaves, decideLeave } from "@/lib/timetracking.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/clinic/staff")({
  component: StaffPage,
  head: () => ({ meta: [{ title: "Personnel & pointage" }] }),
});

function fmt(d: string | null) { return d ? new Date(d).toLocaleString() : "—"; }

function StaffPage() {
  const [clinicId, setClinicId] = useState<string | null>(null);
  const [now, setNow] = useState(new Date());
  const [leaveForm, setLeaveForm] = useState({ kind: "vacation", startsAt: "", endsAt: "", reason: "" });
  const qc = useQueryClient();
  const year = now.getFullYear(); const month = now.getMonth() + 1;
  const cIn = useServerFn(clockIn);
  const cOut = useServerFn(clockOut);
  const fOpen = useServerFn(getOpenEntry);
  const fMine = useServerFn(listMyEntries);
  const fClinic = useServerFn(listClinicEntries);
  const fReport = useServerFn(monthlyHoursReport);
  const fLeaves = useServerFn(listLeaves);
  const fSubmit = useServerFn(submitLeave);
  const fDecide = useServerFn(decideLeave);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { data } = await supabase.from("clinic_members").select("clinic_id").eq("user_id", u.user.id).limit(1).maybeSingle();
      if (data) setClinicId(data.clinic_id);
    })();
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const open = useQuery({ queryKey: ["tt-open"], queryFn: () => fOpen() });
  const mine = useQuery({ queryKey: ["tt-mine"], queryFn: () => fMine({ data: { limit: 50 } }) });
  const clinicEntries = useQuery({
    queryKey: ["tt-clinic", clinicId],
    queryFn: () => fClinic({ data: { clinicId: clinicId! } }),
    enabled: !!clinicId,
  });
  const report = useQuery({
    queryKey: ["tt-report", clinicId, year, month],
    queryFn: () => fReport({ data: { clinicId: clinicId!, year, month } }),
    enabled: !!clinicId,
  });
  const leaves = useQuery({
    queryKey: ["tt-leaves", clinicId],
    queryFn: () => fLeaves({ data: { clinicId: clinicId! } }),
    enabled: !!clinicId,
  });

  const isOpen = !!open.data?.entry;

  async function doClockIn() {
    if (!clinicId) return toast.error("Aucune clinique");
    try { await cIn({ data: { clinicId, note: null } }); qc.invalidateQueries(); toast.success("Pointé entrée"); }
    catch (e: any) { toast.error(e.message); }
  }
  async function doClockOut() {
    try { await cOut({ data: { breakMinutes: 0, note: null } }); qc.invalidateQueries(); toast.success("Pointé sortie"); }
    catch (e: any) { toast.error(e.message); }
  }
  async function doLeave() {
    if (!clinicId || !leaveForm.startsAt || !leaveForm.endsAt) return;
    try {
      await fSubmit({ data: { clinicId, kind: leaveForm.kind as any, startsAt: leaveForm.startsAt, endsAt: leaveForm.endsAt, reason: leaveForm.reason || null } });
      setLeaveForm({ kind: "vacation", startsAt: "", endsAt: "", reason: "" });
      qc.invalidateQueries({ queryKey: ["tt-leaves"] });
      toast.success("Demande envoyée");
    } catch (e: any) { toast.error(e.message); }
  }

  return (
    <div className="container mx-auto py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Personnel & pointage</h1>
          <p className="text-muted-foreground mt-1">Pointage individuel, gestion d'équipe et congés.</p>
        </div>
        <div className="flex gap-2 items-center">
          {isOpen ? (
            <>
              <Badge>Pointé depuis {fmt(open.data!.entry!.clock_in)}</Badge>
              <Button onClick={doClockOut} variant="destructive">Pointer la sortie</Button>
            </>
          ) : (
            <Button onClick={doClockIn}>Pointer l'entrée</Button>
          )}
        </div>
      </div>

      <Tabs defaultValue="me">
        <TabsList>
          <TabsTrigger value="me">Mes pointages</TabsTrigger>
          <TabsTrigger value="team">Équipe (manager)</TabsTrigger>
          <TabsTrigger value="report">Rapport mensuel</TabsTrigger>
          <TabsTrigger value="leaves">Congés</TabsTrigger>
        </TabsList>

        <TabsContent value="me">
          <Card><CardHeader><CardTitle>Mes 50 derniers pointages</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-1 text-sm">
                {(mine.data?.entries ?? []).map((e: any) => (
                  <div key={e.id} className="flex justify-between border-b py-1">
                    <span>{fmt(e.clock_in)} → {fmt(e.clock_out)}</span>
                    <span className="text-muted-foreground">{e.break_minutes ? `${e.break_minutes} min pause` : ""}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="team">
          <Card><CardHeader><CardTitle>Pointages de l'équipe</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-1 text-sm">
                {(clinicEntries.data?.entries ?? []).map((e: any) => (
                  <div key={e.id} className="flex justify-between border-b py-1">
                    <span className="font-medium">{e.user_name}</span>
                    <span>{fmt(e.clock_in)} → {fmt(e.clock_out)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="report">
          <Card><CardHeader><CardTitle>Rapport {month}/{year}</CardTitle></CardHeader>
            <CardContent>
              <table className="w-full text-sm">
                <thead><tr className="border-b"><th className="text-left py-1">Utilisateur</th><th className="text-right">Heures travaillées</th><th className="text-right">Pauses</th><th className="text-right">Pointages</th></tr></thead>
                <tbody>
                  {(report.data?.rows ?? []).map((r: any) => (
                    <tr key={r.user_id} className="border-b">
                      <td className="py-1">{r.user_name}</td>
                      <td className="text-right">{r.hours_worked}h</td>
                      <td className="text-right">{r.hours_break}h</td>
                      <td className="text-right">{r.entries}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="leaves">
          <Card><CardHeader><CardTitle>Demander un congé</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div><Label>Type</Label>
                <Select value={leaveForm.kind} onValueChange={(v) => setLeaveForm({ ...leaveForm, kind: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vacation">Vacances</SelectItem>
                    <SelectItem value="sick">Maladie</SelectItem>
                    <SelectItem value="unpaid">Sans solde</SelectItem>
                    <SelectItem value="other">Autre</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Début</Label><Input type="datetime-local" value={leaveForm.startsAt} onChange={(e) => setLeaveForm({ ...leaveForm, startsAt: e.target.value })} /></div>
              <div><Label>Fin</Label><Input type="datetime-local" value={leaveForm.endsAt} onChange={(e) => setLeaveForm({ ...leaveForm, endsAt: e.target.value })} /></div>
              <div><Label>Raison</Label><Input value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} /></div>
              <div className="md:col-span-4"><Button onClick={doLeave}>Envoyer</Button></div>
            </CardContent>
          </Card>
          <Card className="mt-4"><CardHeader><CardTitle>Demandes en cours</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                {(leaves.data?.leaves ?? []).map((l: any) => (
                  <div key={l.id} className="flex justify-between items-center border-b py-2">
                    <div>
                      <div className="font-medium">{l.user_name} — {l.kind}</div>
                      <div className="text-xs text-muted-foreground">{fmt(l.starts_at)} → {fmt(l.ends_at)} · {l.reason || ""}</div>
                    </div>
                    <div className="flex gap-2 items-center">
                      <Badge variant={l.status === "approved" ? "default" : l.status === "rejected" ? "destructive" : "outline"}>{l.status}</Badge>
                      {l.status === "pending" && (
                        <>
                          <Button size="sm" variant="outline" onClick={async () => { await fDecide({ data: { id: l.id, status: "approved" } }); qc.invalidateQueries({ queryKey: ["tt-leaves"] }); }}>Approuver</Button>
                          <Button size="sm" variant="ghost" onClick={async () => { await fDecide({ data: { id: l.id, status: "rejected" } }); qc.invalidateQueries({ queryKey: ["tt-leaves"] }); }}>Rejeter</Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
