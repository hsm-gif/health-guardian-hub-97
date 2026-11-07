import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  clockIn,
  clockOut,
  getOpenEntry,
  listMyEntries,
  listClinicEntries,
  monthlyHoursReport,
  submitLeave,
  listLeaves,
  decideLeave,
} from "@/lib/timetracking.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { useI18n, errorText } from "@/lib/i18n";
import { codeLabel, statusLabel } from "@/lib/status-labels";

export const Route = createFileRoute("/_authenticated/clinic/staff")({
  component: StaffPage,
  head: () => ({ meta: [{ title: "Personnel & pointage" }] }),
});

function fmt(d: string | null) {
  return d ? new Date(d).toLocaleString() : "—";
}

function StaffPage() {
  const { t } = useI18n();
  const [clinicId, setClinicId] = useState<string | null>(null);
  const [now, setNow] = useState(new Date());
  const [leaveForm, setLeaveForm] = useState({
    kind: "vacation",
    startsAt: "",
    endsAt: "",
    reason: "",
  });
  const qc = useQueryClient();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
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
      const { data } = await supabase
        .from("clinic_members")
        .select("clinic_id")
        .eq("user_id", u.user.id)
        .limit(1)
        .maybeSingle();
      if (data) setClinicId(data.clinic_id);
    })();
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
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
    if (!clinicId) return toast.error(t("common_no_clinic"));
    try {
      await cIn({ data: { clinicId, note: null } });
      qc.invalidateQueries();
      toast.success(t("staff_clocked_in"));
    } catch (e) {
      toast.error(errorText(e, t));
    }
  }
  async function doClockOut() {
    try {
      await cOut({ data: { breakMinutes: 0, note: null } });
      qc.invalidateQueries();
      toast.success(t("staff_clocked_out"));
    } catch (e) {
      toast.error(errorText(e, t));
    }
  }
  async function doLeave() {
    if (!clinicId || !leaveForm.startsAt || !leaveForm.endsAt) return;
    try {
      await fSubmit({
        data: {
          clinicId,
          kind: leaveForm.kind,
          startsAt: leaveForm.startsAt,
          endsAt: leaveForm.endsAt,
          reason: leaveForm.reason || null,
        },
      });
      setLeaveForm({ kind: "vacation", startsAt: "", endsAt: "", reason: "" });
      qc.invalidateQueries({ queryKey: ["tt-leaves"] });
      toast.success(t("staff_request_sent"));
    } catch (e) {
      toast.error(errorText(e, t));
    }
  }

  return (
    <div className="container mx-auto py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">{t("staff_title")}</h1>
          <p className="text-muted-foreground mt-1">{t("staff_subtitle")}</p>
        </div>
        <div className="flex gap-2 items-center">
          {isOpen ? (
            <>
              <Badge>
                {t("staff_clocked_since")} {fmt(open.data!.entry!.clock_in)}
              </Badge>
              <Button onClick={doClockOut} variant="destructive">
                {t("staff_clock_out")}
              </Button>
            </>
          ) : (
            <Button onClick={doClockIn}>{t("staff_clock_in")}</Button>
          )}
        </div>
      </div>

      <Tabs defaultValue="me">
        <TabsList>
          <TabsTrigger value="me">{t("staff_my_entries")}</TabsTrigger>
          <TabsTrigger value="team">{t("staff_team_manager")}</TabsTrigger>
          <TabsTrigger value="report">{t("staff_monthly_report")}</TabsTrigger>
          <TabsTrigger value="leaves">{t("staff_leave")}</TabsTrigger>
        </TabsList>

        <TabsContent value="me">
          <Card>
            <CardHeader>
              <CardTitle>{t("staff_last_50")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1 text-sm">
                {(mine.data?.entries ?? []).map((e) => (
                  <div key={e.id} className="flex justify-between border-b py-1">
                    <span>
                      {fmt(e.clock_in)} → {fmt(e.clock_out)}
                    </span>
                    <span className="text-muted-foreground">
                      {e.break_minutes ? `${e.break_minutes} min pause` : ""}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="team">
          <Card>
            <CardHeader>
              <CardTitle>{t("staff_team_entries")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1 text-sm">
                {(clinicEntries.data?.entries ?? []).map((e) => (
                  <div key={e.id} className="flex justify-between border-b py-1">
                    <span className="font-medium">{e.user_name}</span>
                    <span>
                      {fmt(e.clock_in)} → {fmt(e.clock_out)}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="report">
          <Card>
            <CardHeader>
              <CardTitle>
                {t("staff_report")} {month}/{year}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-start py-1">{t("common_user")}</th>
                    <th className="text-end">{t("staff_hours_worked")}</th>
                    <th className="text-end">{t("staff_breaks")}</th>
                    <th className="text-end">{t("staff_entries")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(report.data?.rows ?? []).map((r) => (
                    <tr key={r.user_id} className="border-b">
                      <td className="py-1">{r.user_name}</td>
                      <td className="text-end">{r.hours_worked}h</td>
                      <td className="text-end">{r.hours_break}h</td>
                      <td className="text-end">{r.entries}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="leaves">
          <Card>
            <CardHeader>
              <CardTitle>{t("staff_request_leave")}</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <Label>{t("type")}</Label>
                <Select
                  value={leaveForm.kind}
                  onValueChange={(v) => setLeaveForm({ ...leaveForm, kind: v })}
                >
                  <SelectTrigger aria-label={t("type")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vacation">{t("staff_leave_vacation")}</SelectItem>
                    <SelectItem value="sick">{t("staff_leave_sick")}</SelectItem>
                    <SelectItem value="unpaid">{t("staff_leave_unpaid")}</SelectItem>
                    <SelectItem value="other">{t("staff_leave_other")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("common_start")}</Label>
                <Input
                  aria-label={t("common_start")}
                  type="datetime-local"
                  value={leaveForm.startsAt}
                  onChange={(e) => setLeaveForm({ ...leaveForm, startsAt: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("common_end")}</Label>
                <Input
                  aria-label={t("common_end")}
                  type="datetime-local"
                  value={leaveForm.endsAt}
                  onChange={(e) => setLeaveForm({ ...leaveForm, endsAt: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("common_reason")}</Label>
                <Input
                  aria-label={t("common_reason")}
                  value={leaveForm.reason}
                  onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                />
              </div>
              <div className="md:col-span-4">
                <Button onClick={doLeave}>{t("common_send")}</Button>
              </div>
            </CardContent>
          </Card>
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>{t("staff_pending_requests")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                {(leaves.data?.leaves ?? []).map((l) => (
                  <div key={l.id} className="flex justify-between items-center border-b py-2">
                    <div>
                      <div className="font-medium">
                        {l.user_name} — {codeLabel(t, "staff_leave_", l.kind)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {fmt(l.starts_at)} → {fmt(l.ends_at)} · {l.reason || ""}
                      </div>
                    </div>
                    <div className="flex gap-2 items-center">
                      <Badge
                        variant={
                          l.status === "approved"
                            ? "default"
                            : l.status === "rejected"
                              ? "destructive"
                              : "outline"
                        }
                      >
                        {statusLabel(t, l.status)}
                      </Badge>
                      {l.status === "pending" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              await fDecide({ data: { id: l.id, status: "approved" } });
                              qc.invalidateQueries({ queryKey: ["tt-leaves"] });
                            }}
                          >
                            {t("approve")}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={async () => {
                              await fDecide({ data: { id: l.id, status: "rejected" } });
                              qc.invalidateQueries({ queryKey: ["tt-leaves"] });
                            }}
                          >
                            {t("common_reject")}
                          </Button>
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
