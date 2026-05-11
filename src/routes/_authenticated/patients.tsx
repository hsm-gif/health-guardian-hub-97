import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Search, User, FolderOpen, Stethoscope, Pill } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { calcAge } from "@/lib/format";
import { PatientFormDialog } from "@/components/patients/PatientFormDialog";

export const Route = createFileRoute("/_authenticated/patients")({
  component: PatientsPage,
});

function PatientsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data: patients = [], isLoading } = useQuery({
    queryKey: ["patients", search],
    queryFn: async () => {
      let q = supabase.from("patients").select("*").order("created_at", { ascending: false });
      if (search) q = q.ilike("full_name", `%${search}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t("patients")}</h1>
        <Button onClick={() => setDialogOpen(true)}>
          <Plus className="h-4 w-4" /> {t("add_patient")}
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute top-1/2 -translate-y-1/2 start-3 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder={t("search_patients")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="ps-10"
        />
      </div>

      {isLoading ? (
        <p className="text-center text-muted-foreground">{t("loading")}</p>
      ) : patients.length === 0 ? (
        <Card className="p-8 text-center">
          <User className="mx-auto h-12 w-12 text-muted-foreground" />
          <p className="mt-2 font-medium">{t("no_patients")}</p>
          <p className="text-sm text-muted-foreground">{t("no_patients_hint")}</p>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {patients.map((p) => (
            <Card key={p.id} className="p-4 transition hover:shadow-md hover:border-primary/40">
              <Link
                to="/patients/$id"
                params={{ id: p.id }}
                className="flex items-start gap-3 group"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary font-semibold">
                  {p.full_name[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold truncate group-hover:text-primary group-hover:underline">
                    {p.full_name}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {p.gender ? t(p.gender as "male" | "female") : ""}
                    {p.date_of_birth && ` · ${calcAge(p.date_of_birth)} ${t("age")}`}
                  </p>
                  {p.phone && (
                    <p className="text-xs text-muted-foreground mt-1">{p.phone}</p>
                  )}
                </div>
              </Link>
              <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                <Button asChild size="sm" variant="outline" className="flex-1">
                  <Link to="/patients/$id" params={{ id: p.id }}>
                    <FolderOpen className="h-4 w-4" /> {t("open_file")}
                  </Link>
                </Button>
                <Button asChild size="sm" variant="ghost">
                  <Link to="/patients/$id" params={{ id: p.id }} search={{ action: "visit" }}>
                    <Stethoscope className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild size="sm" variant="ghost">
                  <Link to="/patients/$id" params={{ id: p.id }} search={{ action: "prescription" }}>
                    <Pill className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <PatientFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        doctorId={user!.id}
        onSaved={() => qc.invalidateQueries({ queryKey: ["patients"] })}
      />
    </div>
  );
}
