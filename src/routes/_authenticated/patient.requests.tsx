import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ClipboardList, CalendarDays, FileText } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/patient/requests")({
  head: () => ({
    meta: [
      { title: "Mes demandes" },
      { name: "description", content: "Vos demandes, réservations et devis." },
    ],
  }),
  component: PatientRequestsPage,
});

function PatientRequestsPage() {
  const { user } = useAuth();

  const { data: patient } = useQuery({
    queryKey: ["patient-self", user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase
        .from("patients")
        .select("id, phone")
        .eq("user_id", user.id)
        .maybeSingle();
      return data;
    },
    enabled: !!user,
  });
  const patientId = patient?.id;

  const { data: requests = [] } = useQuery({
    queryKey: ["patient-service-requests", patientId],
    queryFn: async () => {
      if (!patientId) return [];
      const { data } = await supabase
        .from("service_requests")
        .select("*")
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!patientId,
  });

  const { data: appointments = [] } = useQuery({
    queryKey: ["patient-appointments", patientId],
    queryFn: async () => {
      if (!patientId) return [];
      const { data } = await supabase
        .from("appointments")
        .select("*")
        .eq("patient_id", patientId)
        .order("requested_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!patientId,
  });

  return (
    <div className="container mx-auto max-w-3xl p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon"><Link to="/patient"><ChevronLeft className="h-5 w-5" /></Link></Button>
        <h1 className="text-xl font-semibold">Mes demandes</h1>
      </div>

      <Tabs defaultValue="requests">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="requests"><ClipboardList className="h-4 w-4 mr-1" />Demandes</TabsTrigger>
          <TabsTrigger value="bookings"><CalendarDays className="h-4 w-4 mr-1" />Réservations</TabsTrigger>
          <TabsTrigger value="quotes"><FileText className="h-4 w-4 mr-1" />Devis</TabsTrigger>
        </TabsList>

        <TabsContent value="requests" className="mt-4 space-y-2">
          {requests.length === 0 ? (
            <p className="text-center text-muted-foreground py-16">Aucune demande trouvée</p>
          ) : (
            requests.map((r: any) => (
              <Card key={r.id} className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium">{r.service_type || "Demande"}</div>
                  <Badge variant="secondary">{r.status}</Badge>
                </div>
                {r.notes && <div className="text-sm text-muted-foreground mt-1">{r.notes}</div>}
                <div className="text-xs text-muted-foreground mt-1">{formatDate(r.created_at)}</div>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="bookings" className="mt-4 space-y-2">
          {appointments.length === 0 ? (
            <p className="text-center text-muted-foreground py-16">Aucune réservation trouvée</p>
          ) : (
            appointments.map((a: any) => (
              <Card key={a.id} className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium">{a.reason || "Consultation"}</div>
                  <Badge variant={a.status === "confirmed" ? "default" : "secondary"}>{a.status}</Badge>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {a.requested_at ? formatDate(a.requested_at) : "—"}
                </div>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="quotes" className="mt-4">
          <p className="text-center text-muted-foreground py-16">Aucun devis trouvé</p>
        </TabsContent>
      </Tabs>
    </div>
  );
}
