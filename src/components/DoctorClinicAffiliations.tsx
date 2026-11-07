import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Building2, Plus, Trash2, Search, ExternalLink, Loader2, Crown } from "lucide-react";

type Affiliation = {
  id: string;
  clinic_id: string;
  specialty: string | null;
  is_owner: boolean;
  status: "pending" | "active" | "rejected";
  clinic: {
    id: string;
    name: string;
    slug: string;
    city: string | null;
    logo_url: string | null;
  } | null;
};

type ClinicHit = {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  logo_url: string | null;
};

export function DoctorClinicAffiliations({ doctorId }: { doctorId: string }) {
  const { t, lang } = useI18n();
  const ar = lang === "ar";
  const [items, setItems] = useState<Affiliation[]>([]);
  const [loading, setLoading] = useState(true);

  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [hits, setHits] = useState<ClinicHit[]>([]);
  const [specialty, setSpecialty] = useState("");
  const [selected, setSelected] = useState<ClinicHit | null>(null);
  const [adding, setAdding] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("clinic_doctors")
      .select(
        "id, clinic_id, specialty, is_owner, status, clinic:clinics(id,name,slug,city,logo_url)",
      )
      .eq("doctor_id", doctorId)
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    setItems((data as unknown as Affiliation[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    if (doctorId) load(); /* eslint-disable-next-line */
  }, [doctorId]);

  useEffect(() => {
    if (!open) return;
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      return;
    }
    let cancel = false;
    setSearching(true);
    (async () => {
      const { data } = await supabase
        .from("clinics")
        .select("id,name,slug,city,logo_url")
        .ilike("name", `%${term}%`)
        .eq("active", true)
        .limit(15);
      if (!cancel) {
        setHits((data as ClinicHit[]) ?? []);
        setSearching(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [q, open]);

  const requestAffiliation = async () => {
    if (!selected) return;
    setAdding(true);
    const { error } = await supabase.from("clinic_doctors").insert({
      clinic_id: selected.id,
      doctor_id: doctorId,
      specialty: specialty.trim() || null,
      status: "pending",
    });
    setAdding(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("staff_request_sent"));
    setOpen(false);
    setSelected(null);
    setSpecialty("");
    setQ("");
    setHits([]);
    load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("clinic_doctors").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setItems((s) => s.filter((x) => x.id !== id));
  };

  const statusLabel = (s: Affiliation["status"]) =>
    s === "active" ? t("active") : s === "pending" ? t("status_pending") : t("status_rejected");

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-primary">{t("aff_title")}</h2>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Plus className="h-4 w-4" />
                {t("common_add")}
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{t("aff_link")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    autoFocus
                    placeholder={t("aff_search")}
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setSelected(null);
                    }}
                    className="ps-8"
                  />
                </div>
                <div className="max-h-56 overflow-y-auto rounded-md border">
                  {searching && (
                    <div className="p-3 text-center text-sm text-muted-foreground">
                      <Loader2 className="inline h-4 w-4 animate-spin" />
                    </div>
                  )}
                  {!searching && hits.length === 0 && q.trim().length >= 2 && (
                    <p className="p-3 text-center text-sm text-muted-foreground">
                      {t("prof_no_results")}
                    </p>
                  )}
                  {hits.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelected(c)}
                      className={`flex w-full items-center gap-3 px-3 py-2 text-start hover:bg-muted ${selected?.id === c.id ? "bg-muted" : ""}`}
                    >
                      <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded bg-muted">
                        {c.logo_url ? (
                          <img src={c.logo_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Building2 className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{c.name}</p>
                        {c.city && (
                          <p className="truncate text-xs text-muted-foreground">{c.city}</p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
                {selected && (
                  <div>
                    <Label>{t("aff_specialty")}</Label>
                    <Input
                      aria-label={t("aff_specialty")}
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      placeholder={t("prof_eg_cardiology")}
                    />
                  </div>
                )}
                <Button
                  disabled={!selected || adding}
                  onClick={requestAffiliation}
                  className="w-full"
                >
                  {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : t("submit_request")}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <p className="text-xs text-muted-foreground">{t("aff_note")}</p>

        {loading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <p className="rounded-md border border-dashed py-6 text-center text-sm text-muted-foreground">
            {t("aff_none")}
          </p>
        ) : (
          <ul className="space-y-2">
            {items.map((a) => (
              <li key={a.id} className="flex items-center gap-3 rounded-md border p-2">
                <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded bg-muted">
                  {a.clinic?.logo_url ? (
                    <img src={a.clinic.logo_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Building2 className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium">{a.clinic?.name ?? "—"}</p>
                    {a.is_owner && (
                      <Badge variant="secondary" className="gap-1">
                        <Crown className="h-3 w-3" />
                        {t("cm_role_super_admin")}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {a.specialty && <span>{a.specialty}</span>}
                    <Badge
                      variant={
                        a.status === "active"
                          ? "default"
                          : a.status === "pending"
                            ? "outline"
                            : "destructive"
                      }
                      className="h-4 px-1.5 text-[10px]"
                    >
                      {statusLabel(a.status)}
                    </Badge>
                  </div>
                </div>
                {a.clinic?.slug && (
                  <Button asChild size="icon" variant="ghost">
                    <Link
                      to="/clinic/$slug"
                      params={{ slug: a.clinic.slug }}
                      aria-label={t("a11y_open_clinic")}
                    >
                      <ExternalLink className="h-4 w-4" />
                    </Link>
                  </Button>
                )}
                {!a.is_owner && (
                  <Button
                    aria-label={t("delete")}
                    size="icon"
                    variant="ghost"
                    onClick={() => remove(a.id)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
