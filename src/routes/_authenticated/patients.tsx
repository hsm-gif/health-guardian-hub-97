import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Search, User, FolderOpen, Stethoscope, Pill } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState, LoadingState } from "@/components/common/PageStates";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { calcAge } from "@/lib/format";
import { PatientFormDialog } from "@/components/patients/PatientFormDialog";
import { LoadMore, PAGE_SIZE, pageRange } from "@/components/common/LoadMore";

export const Route = createFileRoute("/_authenticated/patients")({
  component: PatientsPage,
});

function PatientsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);

  // Paginated: read in one request, the list would stop at 1,000 patients.
  const list = useInfiniteQuery({
    queryKey: ["patients", search],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let q = supabase
        .from("patients")
        .select("id, full_name, gender, date_of_birth, phone", {
          count: pageParam === 0 ? "exact" : undefined,
        })
        .order("created_at", { ascending: false })
        .range(...pageRange(pageParam));
      if (search) q = q.ilike("full_name", `%${search}%`);
      const { data, error, count } = await q;
      if (error) throw error;
      return { rows: data ?? [], count };
    },
    getNextPageParam: (last, all) => (last.rows.length === PAGE_SIZE ? all.length : undefined),
  });
  const patients = list.data?.pages.flatMap((p) => p.rows) ?? [];
  const isLoading = list.isLoading;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("patients")}
        className="mb-0"
        actions={
          <Button onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" /> {t("add_patient")}
          </Button>
        }
      />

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
        <LoadingState rows={3} />
      ) : patients.length === 0 ? (
        <Card>
          <EmptyState
            icon={User}
            title={t("no_patients")}
            description={t("no_patients_hint")}
            action={
              <Button size="sm" onClick={() => setDialogOpen(true)}>
                <Plus className="h-4 w-4" /> {t("add_patient")}
              </Button>
            }
          />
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
                  {p.phone && <p className="text-xs text-muted-foreground mt-1">{p.phone}</p>}
                </div>
              </Link>
              <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                <Button asChild size="sm" variant="outline" className="flex-1">
                  <Link to="/patients/$id" params={{ id: p.id }}>
                    <FolderOpen className="h-4 w-4" /> {t("open_file")}
                  </Link>
                </Button>
                <Button asChild size="sm" variant="ghost">
                  <Link
                    to="/patients/$id"
                    params={{ id: p.id }}
                    search={{ action: "visit" }}
                    aria-label={t("add_visit")}
                  >
                    <Stethoscope className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild size="sm" variant="ghost">
                  <Link
                    to="/patients/$id"
                    params={{ id: p.id }}
                    search={{ action: "prescription" }}
                    aria-label={t("new_prescription")}
                  >
                    <Pill className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <LoadMore
        shown={patients.length}
        total={list.data?.pages[0]?.count}
        hasMore={list.hasNextPage}
        loading={list.isFetchingNextPage}
        onMore={() => void list.fetchNextPage()}
      />

      <PatientFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        doctorId={user!.id}
        onSaved={() => qc.invalidateQueries({ queryKey: ["patients"] })}
      />
    </div>
  );
}
