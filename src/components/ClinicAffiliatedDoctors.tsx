import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Crown, Stethoscope } from "lucide-react";

type Row = {
  id: string;
  specialty: string | null;
  is_owner: boolean;
  doctor_id: string;
  doctor: {
    id: string;
    full_name: string | null;
    specialty: string | null;
    avatar_url: string | null;
  } | null;
};

export function ClinicAffiliatedDoctors({ clinicId }: { clinicId: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("clinic_doctors")
        .select("id, specialty, is_owner, doctor_id, doctor:profiles!clinic_doctors_doctor_id_fkey(id,full_name,specialty,avatar_url)")
        .eq("clinic_id", clinicId)
        .eq("status", "active")
        .order("is_owner", { ascending: false });
      // Fallback without FK alias (no FK constraint declared between clinic_doctors.doctor_id and profiles)
      let final = (data as unknown as Row[]) ?? [];
      if (!data) {
        const { data: base } = await supabase
          .from("clinic_doctors")
          .select("id, specialty, is_owner, doctor_id")
          .eq("clinic_id", clinicId)
          .eq("status", "active")
          .order("is_owner", { ascending: false });
        const ids = (base ?? []).map((r) => r.doctor_id);
        let profiles: Row["doctor"][] = [];
        if (ids.length) {
          const { data: profs } = await supabase
            .from("profiles")
            .select("id,full_name,specialty,avatar_url")
            .in("id", ids);
          profiles = (profs as Row["doctor"][]) ?? [];
        }
        final = (base ?? []).map((r) => ({
          ...r,
          doctor: profiles.find((p) => p?.id === r.doctor_id) ?? null,
        }));
      }
      setRows(final);
      setLoading(false);
    })();
  }, [clinicId]);

  if (loading) return null;
  if (rows.length === 0) return null;

  return (
    <Card>
      <CardContent className="p-6">
        <h2 className="mb-4 flex items-center gap-2 font-semibold">
          <Stethoscope className="h-4 w-4" /> Médecins conventionnés
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {rows.map((r) => {
            const name = r.doctor?.full_name || "—";
            const initials = name.split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();
            const spec = r.specialty || r.doctor?.specialty;
            return (
              <li key={r.id}>
                <Link
                  to="/u/$id"
                  params={{ id: r.doctor_id }}
                  className="flex items-center gap-3 rounded-md border p-3 transition hover:bg-muted"
                >
                  <Avatar className="h-10 w-10">
                    {r.doctor?.avatar_url && <AvatarImage src={r.doctor.avatar_url} alt={name} />}
                    <AvatarFallback>{initials}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-medium">{name}</p>
                      {r.is_owner && <Crown className="h-3.5 w-3.5 text-amber-500" />}
                    </div>
                    {spec && <p className="truncate text-xs text-muted-foreground">{spec}</p>}
                  </div>
                  {r.is_owner && <Badge variant="secondary" className="text-[10px]">Propriétaire</Badge>}
                </Link>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
