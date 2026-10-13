import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  ImagePlus, X, Loader2, ExternalLink, Plus, Trash2, Save, MapPin,
  CalendarDays, ListOrdered, Users, Package, FileText, BarChart3, FileSignature,
  Code2, DollarSign, Pill, Tag, ArrowUp,
} from "lucide-react";
import { AdminBillingCodes } from "./admin.billing-codes";
import { AdminPricingPage } from "./admin.pricing";
import { AdminDiseasesPage } from "./admin.diseases";
import { AdminLabelTemplates } from "./admin.label-templates";
import { TasksManager } from "@/components/clinic/TasksManager";
import { RoomsManager } from "@/components/clinic/RoomsManager";
import { SmsManager } from "@/components/clinic/SmsManager";
import { WilayaSelect } from "@/components/common/WilayaSelect";

export const Route = createFileRoute("/_authenticated/clinic/manage")({
  component: ClinicManagePage,
});

type Clinic = {
  id: string;
  slug: string;
  owner_id: string;
  name: string;
  bio: string;
  specialties: string[];
  equipment: string[];
  images: string[];
  cover_image: string | null;
  logo_url: string | null;
  address: string;
  wilaya_code: string | null;
  city: string;
  country: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  phone_country_code: string;
  email: string;
  website: string;
  hours: Record<string, string>;
};

type Service = {
  id: string;
  clinic_id: string;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  duration_minutes: number | null;
  active: boolean;
  sort_order: number;
};

type Member = {
  id: string;
  user_id: string;
  role: "super_admin" | "admin" | "manager" | "staff";
  profile?: { full_name: string | null; avatar_url: string | null } | null;
};

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY_LABELS: Record<string, string> = {
  mon: "Lundi", tue: "Mardi", wed: "Mercredi", thu: "Jeudi",
  fri: "Vendredi", sat: "Samedi", sun: "Dimanche",
};

function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60);
}

function ClinicManagePage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [tagInput, setTagInput] = useState({ spec: "", eq: "" });
  const fileInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  // Service dialog
  const [svcOpen, setSvcOpen] = useState(false);
  const [svcEdit, setSvcEdit] = useState<Partial<Service> | null>(null);

  // Member dialog
  const [memberOpen, setMemberOpen] = useState(false);
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<Member["role"]>("manager");

  useEffect(() => {
    if (!user) return;
    loadClinic();
  }, [user]);

  async function loadClinic() {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("clinics")
      .select("*")
      .eq("owner_id", user.id)
      .maybeSingle();
    if (data) {
      setClinic({ ...data, hours: data.hours || {} } as Clinic);
      const [{ data: svc }, { data: mem }] = await Promise.all([
        supabase.from("clinic_services").select("*").eq("clinic_id", data.id).order("sort_order"),
        supabase.from("clinic_members").select("*").eq("clinic_id", data.id),
      ]);
      setServices((svc as Service[]) ?? []);
      const memberRows = (mem as Member[]) ?? [];
      if (memberRows.length) {
        const ids = memberRows.map((m) => m.user_id);
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name, avatar_url")
          .in("id", ids);
        const byId = new Map((profs || []).map((p: any) => [p.id, p]));
        setMembers(memberRows.map((m) => ({ ...m, profile: byId.get(m.user_id) || null })));
      } else {
        setMembers([]);
      }
    }
    setLoading(false);
  }

  async function createClinic() {
    if (!user || !newName.trim()) return;
    const slug = (newSlug || slugify(newName)).trim();
    if (!slug) return toast.error("Slug invalide");
    setSaving(true);
    const { error } = await supabase.from("clinics").insert({
      owner_id: user.id,
      name: newName.trim(),
      slug,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Clinique créée");
    setNewName("");
    setNewSlug("");
    loadClinic();
  }

  async function saveClinic(patch: Partial<Clinic>) {
    if (!clinic) return;
    setSaving(true);
    const { error } = await supabase.from("clinics").update(patch).eq("id", clinic.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    setClinic({ ...clinic, ...patch });
    toast.success("Enregistré");
  }

  async function uploadFiles(files: FileList, target: "images" | "logo" | "cover") {
    if (!user || !clinic) return;
    const uploaded: string[] = [];
    for (const file of Array.from(files)) {
      const path = `${user.id}/${clinic.id}/${Date.now()}-${file.name}`;
      const { error } = await supabase.storage.from("clinic-media").upload(path, file);
      if (error) {
        toast.error(error.message);
        continue;
      }
      const { data } = supabase.storage.from("clinic-media").getPublicUrl(path);
      uploaded.push(data.publicUrl);
    }
    if (!uploaded.length) return;
    if (target === "images") {
      saveClinic({ images: [...(clinic.images || []), ...uploaded] });
    } else if (target === "logo") {
      saveClinic({ logo_url: uploaded[0] });
    } else {
      saveClinic({ cover_image: uploaded[0] });
    }
  }

  function removeImage(url: string) {
    if (!clinic) return;
    saveClinic({ images: clinic.images.filter((i) => i !== url) });
  }

  function addTag(field: "specialties" | "equipment", val: string) {
    if (!clinic || !val.trim()) return;
    const arr = [...(clinic[field] || [])];
    if (!arr.includes(val.trim())) arr.push(val.trim());
    saveClinic({ [field]: arr } as any);
  }

  function removeTag(field: "specialties" | "equipment", val: string) {
    if (!clinic) return;
    saveClinic({ [field]: clinic[field].filter((v) => v !== val) } as any);
  }

  async function saveService() {
    if (!clinic || !svcEdit?.name) return;
    const payload = {
      clinic_id: clinic.id,
      name: svcEdit.name,
      description: svcEdit.description || null,
      price: Number(svcEdit.price ?? 0),
      currency: svcEdit.currency || "DZD",
      duration_minutes: svcEdit.duration_minutes ? Number(svcEdit.duration_minutes) : null,
      active: svcEdit.active ?? true,
      sort_order: svcEdit.sort_order ?? services.length,
    };
    const { error } = svcEdit.id
      ? await supabase.from("clinic_services").update(payload).eq("id", svcEdit.id)
      : await supabase.from("clinic_services").insert(payload);
    if (error) return toast.error(error.message);
    setSvcOpen(false);
    setSvcEdit(null);
    loadClinic();
  }

  async function deleteService(id: string) {
    if (!confirm("Supprimer ce service ?")) return;
    const { error } = await supabase.from("clinic_services").delete().eq("id", id);
    if (error) return toast.error(error.message);
    loadClinic();
  }

  async function addMember() {
    if (!clinic || !memberEmail.trim()) return;
    const input = memberEmail.trim();
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (uuidRegex.test(input)) {
      const { error } = await supabase.from("clinic_members").insert({
        clinic_id: clinic.id,
        user_id: input,
        role: memberRole,
      });
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.rpc("add_clinic_member_by_email", {
        _clinic_id: clinic.id,
        _email: input,
        _role: memberRole,
      });
      if (error) {
        if (error.message?.includes("user_not_found"))
          return toast.error("Aucun utilisateur trouvé avec cet email");
        return toast.error(error.message);
      }
    }
    toast.success("Membre ajouté");
    setMemberOpen(false);
    setMemberEmail("");
    loadClinic();
  }

  async function removeMember(memberId: string, userId: string) {
    if (clinic && userId === clinic.owner_id) {
      return toast.error("Impossible de retirer le propriétaire");
    }
    if (!confirm("Retirer ce membre ?")) return;
    const { error } = await supabase.from("clinic_members").delete().eq("id", memberId);
    if (error) return toast.error(error.message);
    loadClinic();
  }

  const menuRef = useRef<HTMLDivElement | null>(null);
  const [showBackTop, setShowBackTop] = useState(false);
  useEffect(() => {
    const onScroll = () => setShowBackTop(window.scrollY > 400);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const scrollToMenu = () =>
    menuRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!clinic) {
    return (
      <div className="mx-auto max-w-md">
        <Card>
          <CardContent className="space-y-4 p-6">
            <h1 className="text-xl font-semibold">Créer votre clinique</h1>
            <p className="text-sm text-muted-foreground">
              Configurez votre page publique pour permettre aux patients de vous trouver et prendre rendez-vous.
            </p>
            <div className="space-y-2">
              <Label>Nom de la clinique</Label>
              <Input
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (!newSlug) setNewSlug(slugify(e.target.value));
                }}
                placeholder="Cabinet Dr. Ahmed"
              />
            </div>
            <div className="space-y-2">
              <Label>Lien public (slug)</Label>
              <div className="flex items-center gap-1 text-sm">
                <span className="text-muted-foreground">/clinic/</span>
                <Input
                  value={newSlug}
                  onChange={(e) => setNewSlug(slugify(e.target.value))}
                  placeholder="cabinet-ahmed"
                />
              </div>
            </div>
            <Button onClick={createClinic} disabled={saving || !newName.trim()} className="w-full">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Créer"}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6" ref={menuRef}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{clinic.name}</h1>
          <p className="text-sm text-muted-foreground">
            Page publique : <code>/clinic/{clinic.slug}</code>
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/clinic/$slug" params={{ slug: clinic.slug }} target="_blank">
            <ExternalLink className="h-4 w-4" /> Voir la page
          </Link>
        </Button>
      </div>

      {/* Opérations de la clinique — accès rapide */}
      <Card>
        <CardContent className="p-4">
          <h3 className="mb-3 text-sm font-semibold text-muted-foreground">
            Opérations
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {[
              { to: "/clinic/analytics", label: "KPIs", icon: BarChart3 },
              { to: "/appointments", label: "Rendez-vous", icon: CalendarDays },
              { to: "/clinic/queue", label: "File d'attente", icon: ListOrdered },
              { to: "/patients", label: "Patients", icon: Users },
              { to: "/clinic/inventory", label: "Stock", icon: Package },
              { to: "/settings/prescription", label: "Ordonnances", icon: FileSignature },
              { to: "/lab/invoices", label: "Factures", icon: FileText },
              { to: "/clinic/analytics", label: "Analyses", icon: BarChart3 },
            ].map((op) => (
              <Link
                key={op.label}
                to={op.to}
                className="flex flex-col items-center gap-1 rounded-lg border bg-card p-3 text-center text-xs font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                <op.icon className="h-5 w-5" />
                <span>{op.label}</span>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="info">
        <div className="-mx-2 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <TabsList className="inline-flex h-auto w-max flex-nowrap gap-1">
            <TabsTrigger value="info" className="shrink-0">Infos</TabsTrigger>
            <TabsTrigger value="media" className="shrink-0">Médias</TabsTrigger>
            <TabsTrigger value="specs" className="shrink-0">Spécialités</TabsTrigger>
            <TabsTrigger value="services" className="shrink-0">Services</TabsTrigger>
            <TabsTrigger value="hours" className="shrink-0">Horaires</TabsTrigger>
            <TabsTrigger value="location" className="shrink-0">Localisation</TabsTrigger>
            <TabsTrigger value="members" className="shrink-0">Équipe</TabsTrigger>
            <TabsTrigger value="tasks" className="shrink-0">Tâches</TabsTrigger>
            <TabsTrigger value="rooms" className="shrink-0">Bloc / Salles</TabsTrigger>
            <TabsTrigger value="sms" className="shrink-0">SMS</TabsTrigger>
            <TabsTrigger value="billing" className="shrink-0 gap-1"><Code2 className="h-3.5 w-3.5" />Codes d'actes</TabsTrigger>
            <TabsTrigger value="pricing" className="shrink-0 gap-1"><DollarSign className="h-3.5 w-3.5" />Tarifs</TabsTrigger>
            <TabsTrigger value="diseases" className="shrink-0 gap-1"><Pill className="h-3.5 w-3.5" />Maladies</TabsTrigger>
            <TabsTrigger value="labels" className="shrink-0 gap-1"><Tag className="h-3.5 w-3.5" />Étiquettes</TabsTrigger>
          </TabsList>
        </div>

        {/* Infos */}
        <TabsContent value="info" className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Nom</Label>
                  <Input
                    value={clinic.name}
                    onChange={(e) => setClinic({ ...clinic, name: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Slug</Label>
                  <Input
                    value={clinic.slug}
                    onChange={(e) => setClinic({ ...clinic, slug: slugify(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>Téléphone</Label>
                  <div className="flex gap-2">
                    <Input
                      className="w-20"
                      placeholder="+213"
                      value={clinic.phone_country_code || ""}
                      onChange={(e) => setClinic({ ...clinic, phone_country_code: e.target.value })}
                    />
                    <Input
                      value={clinic.phone || ""}
                      onChange={(e) => setClinic({ ...clinic, phone: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={clinic.email || ""}
                    onChange={(e) => setClinic({ ...clinic, email: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>Site web</Label>
                  <Input
                    value={clinic.website || ""}
                    onChange={(e) => setClinic({ ...clinic, website: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>À propos</Label>
                  <Textarea
                    rows={4}
                    value={clinic.bio || ""}
                    onChange={(e) => setClinic({ ...clinic, bio: e.target.value })}
                  />
                </div>
              </div>
              <Button
                onClick={() =>
                  saveClinic({
                    name: clinic.name,
                    slug: clinic.slug,
                    phone: clinic.phone,
                    phone_country_code: clinic.phone_country_code,
                    email: clinic.email,
                    website: clinic.website,
                    bio: clinic.bio,
                  })
                }
                disabled={saving}
              >
                <Save className="h-4 w-4" /> Enregistrer
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Médias */}
        <TabsContent value="media" className="space-y-4">
          <Card>
            <CardContent className="space-y-6 p-6">
              <div>
                <Label>Logo</Label>
                <div className="mt-2 flex items-center gap-3">
                  {clinic.logo_url && (
                    <img src={clinic.logo_url} alt="" className="h-16 w-16 rounded-lg object-cover" />
                  )}
                  <input
                    ref={logoInput}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => e.target.files && uploadFiles(e.target.files, "logo")}
                  />
                  <Button variant="outline" size="sm" onClick={() => logoInput.current?.click()}>
                    <ImagePlus className="h-4 w-4" /> Changer
                  </Button>
                </div>
              </div>

              <div>
                <Label>Image de couverture</Label>
                <div className="mt-2 space-y-2">
                  {clinic.cover_image && (
                    <img src={clinic.cover_image} alt="" className="h-32 w-full rounded-lg object-cover" />
                  )}
                  <input
                    ref={coverInput}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => e.target.files && uploadFiles(e.target.files, "cover")}
                  />
                  <Button variant="outline" size="sm" onClick={() => coverInput.current?.click()}>
                    <ImagePlus className="h-4 w-4" /> Changer
                  </Button>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <Label>Galerie ({clinic.images?.length || 0})</Label>
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => e.target.files && uploadFiles(e.target.files, "images")}
                  />
                  <Button size="sm" onClick={() => fileInput.current?.click()}>
                    <ImagePlus className="h-4 w-4" /> Ajouter
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(clinic.images || []).map((url) => (
                    <div key={url} className="group relative aspect-square overflow-hidden rounded-lg bg-muted">
                      <img src={url} alt="" className="h-full w-full object-cover" />
                      <button
                        onClick={() => removeImage(url)}
                        className="absolute right-1 top-1 rounded-full bg-destructive/90 p-1 text-destructive-foreground opacity-0 transition group-hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Specialties & equipment */}
        <TabsContent value="specs" className="space-y-4">
          <Card>
            <CardContent className="space-y-6 p-6">
              <div>
                <Label>Spécialités</Label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {clinic.specialties?.map((s) => (
                    <Badge key={s} variant="secondary" className="gap-1">
                      {s}
                      <button onClick={() => removeTag("specialties", s)}>
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <Input
                    value={tagInput.spec}
                    onChange={(e) => setTagInput({ ...tagInput, spec: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        addTag("specialties", tagInput.spec);
                        setTagInput({ ...tagInput, spec: "" });
                      }
                    }}
                    placeholder="Cardiologie, Pédiatrie..."
                  />
                  <Button
                    onClick={() => {
                      addTag("specialties", tagInput.spec);
                      setTagInput({ ...tagInput, spec: "" });
                    }}
                  >
                    Ajouter
                  </Button>
                </div>
              </div>

              <div>
                <Label>Équipements</Label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {clinic.equipment?.map((s) => (
                    <Badge key={s} variant="outline" className="gap-1">
                      {s}
                      <button onClick={() => removeTag("equipment", s)}>
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <Input
                    value={tagInput.eq}
                    onChange={(e) => setTagInput({ ...tagInput, eq: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        addTag("equipment", tagInput.eq);
                        setTagInput({ ...tagInput, eq: "" });
                      }
                    }}
                    placeholder="Échographe, ECG..."
                  />
                  <Button
                    onClick={() => {
                      addTag("equipment", tagInput.eq);
                      setTagInput({ ...tagInput, eq: "" });
                    }}
                  >
                    Ajouter
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Services */}
        <TabsContent value="services" className="space-y-4">
          <Card>
            <CardContent className="p-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-semibold">Services & Tarifs</h3>
                <Dialog open={svcOpen} onOpenChange={(o) => { setSvcOpen(o); if (!o) setSvcEdit(null); }}>
                  <DialogTrigger asChild>
                    <Button size="sm" onClick={() => setSvcEdit({ active: true, currency: "DZD" })}>
                      <Plus className="h-4 w-4" /> Service
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{svcEdit?.id ? "Modifier" : "Nouveau"} service</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                      <div>
                        <Label>Nom</Label>
                        <Input
                          value={svcEdit?.name || ""}
                          onChange={(e) => setSvcEdit({ ...svcEdit, name: e.target.value })}
                        />
                      </div>
                      <div>
                        <Label>Description</Label>
                        <Textarea
                          value={svcEdit?.description || ""}
                          onChange={(e) => setSvcEdit({ ...svcEdit, description: e.target.value })}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <Label>Prix</Label>
                          <Input
                            type="number"
                            value={svcEdit?.price ?? ""}
                            onChange={(e) => setSvcEdit({ ...svcEdit, price: Number(e.target.value) })}
                          />
                        </div>
                        <div>
                          <Label>Devise</Label>
                          <Input
                            value={svcEdit?.currency || "DZD"}
                            onChange={(e) => setSvcEdit({ ...svcEdit, currency: e.target.value })}
                          />
                        </div>
                        <div>
                          <Label>Durée (min)</Label>
                          <Input
                            type="number"
                            value={svcEdit?.duration_minutes ?? ""}
                            onChange={(e) => setSvcEdit({ ...svcEdit, duration_minutes: Number(e.target.value) })}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={svcEdit?.active ?? true}
                          onCheckedChange={(v) => setSvcEdit({ ...svcEdit, active: v })}
                        />
                        <Label>Actif</Label>
                      </div>
                      <Button onClick={saveService} className="w-full">Enregistrer</Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nom</TableHead>
                    <TableHead>Prix</TableHead>
                    <TableHead>Durée</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {services.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-sm text-muted-foreground">
                        Aucun service
                      </TableCell>
                    </TableRow>
                  )}
                  {services.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell>{s.price} {s.currency}</TableCell>
                      <TableCell>{s.duration_minutes ? `${s.duration_minutes} min` : "—"}</TableCell>
                      <TableCell>
                        {s.active ? <Badge>Actif</Badge> : <Badge variant="outline">Inactif</Badge>}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => { setSvcEdit(s); setSvcOpen(true); }}
                        >
                          Modifier
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => deleteService(s.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Hours */}
        <TabsContent value="hours" className="space-y-4">
          <Card>
            <CardContent className="space-y-3 p-6">
              {DAYS.map((d) => (
                <div key={d} className="grid grid-cols-3 items-center gap-3">
                  <Label>{DAY_LABELS[d]}</Label>
                  <Input
                    className="col-span-2"
                    placeholder="08:00 - 17:00"
                    value={clinic.hours?.[d] || ""}
                    onChange={(e) =>
                      setClinic({
                        ...clinic,
                        hours: { ...clinic.hours, [d]: e.target.value },
                      })
                    }
                  />
                </div>
              ))}
              <Button onClick={() => saveClinic({ hours: clinic.hours })} disabled={saving}>
                <Save className="h-4 w-4" /> Enregistrer
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Location */}
        <TabsContent value="location" className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-6">
              <div>
                <Label>Adresse</Label>
                <Input
                  value={clinic.address || ""}
                  onChange={(e) => setClinic({ ...clinic, address: e.target.value })}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <Label>Wilaya</Label>
                  <WilayaSelect
                    value={clinic.wilaya_code}
                    onChange={(code) => setClinic({ ...clinic, wilaya_code: code })}
                  />
                </div>
                <div>
                  <Label>Ville / commune</Label>
                  <Input
                    value={clinic.city || ""}
                    onChange={(e) => setClinic({ ...clinic, city: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Pays</Label>
                  <Input
                    value={clinic.country || ""}
                    onChange={(e) => setClinic({ ...clinic, country: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Latitude</Label>
                  <Input
                    type="number"
                    step="0.000001"
                    value={clinic.lat ?? ""}
                    onChange={(e) => setClinic({ ...clinic, lat: e.target.value ? Number(e.target.value) : null })}
                  />
                </div>
                <div>
                  <Label>Longitude</Label>
                  <Input
                    type="number"
                    step="0.000001"
                    value={clinic.lng ?? ""}
                    onChange={(e) => setClinic({ ...clinic, lng: e.target.value ? Number(e.target.value) : null })}
                  />
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!navigator.geolocation) return toast.error("Géolocalisation indisponible");
                  navigator.geolocation.getCurrentPosition(
                    (pos) => setClinic({ ...clinic, lat: pos.coords.latitude, lng: pos.coords.longitude }),
                    () => toast.error("Impossible d'obtenir la position"),
                  );
                }}
              >
                <MapPin className="h-4 w-4" /> Utiliser ma position
              </Button>
              <div>
                <Button
                  onClick={() =>
                    saveClinic({
                      address: clinic.address,
                      wilaya_code: clinic.wilaya_code,
                      city: clinic.city,
                      country: clinic.country,
                      lat: clinic.lat,
                      lng: clinic.lng,
                    })
                  }
                  disabled={saving}
                >
                  <Save className="h-4 w-4" /> Enregistrer
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Members */}
        <TabsContent value="members" className="space-y-4">
          <Card>
            <CardContent className="p-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-semibold">Équipe ({members.length})</h3>
                <Dialog open={memberOpen} onOpenChange={setMemberOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm"><Plus className="h-4 w-4" /> Membre</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Ajouter un membre</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                      <div>
                        <Label>Email ou ID utilisateur</Label>
                        <Input
                          value={memberEmail}
                          onChange={(e) => setMemberEmail(e.target.value)}
                          placeholder="membre@exemple.com"
                        />
                        <p className="mt-1 text-xs text-muted-foreground">
                          L'utilisateur doit déjà avoir un compte sur la plateforme.
                        </p>
                      </div>
                      <div>
                        <Label>Rôle</Label>
                        <Select value={memberRole} onValueChange={(v) => setMemberRole(v as Member["role"])}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="admin">Administrateur</SelectItem>
                            <SelectItem value="manager">Gestionnaire</SelectItem>
                            <SelectItem value="staff">Personnel</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <Button onClick={addMember} className="w-full">Ajouter</Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nom</TableHead>
                    <TableHead>Rôle</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="font-medium">
                        {m.profile?.full_name || m.user_id.slice(0, 8)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={m.role === "super_admin" ? "default" : "secondary"}>
                          {m.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {m.role !== "super_admin" && (
                          <Button variant="ghost" size="sm" onClick={() => removeMember(m.id, m.user_id)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tâches d'équipe */}
        <TabsContent value="tasks" className="space-y-4">
          <TasksManager clinicId={clinic.id} members={members} />
        </TabsContent>

        {/* Bloc opératoire / salles */}
        <TabsContent value="rooms" className="space-y-4">
          <RoomsManager clinicId={clinic.id} />
        </TabsContent>

        {/* SMS notifications */}
        <TabsContent value="sms" className="space-y-4">
          <SmsManager clinicId={clinic.id} clinicName={clinic.name} />
        </TabsContent>

        {/* Codes d'actes (plateforme) */}
        <TabsContent value="billing" className="space-y-4">
          <AdminBillingCodes />
        </TabsContent>

        {/* Tarifs services (plateforme) */}
        <TabsContent value="pricing" className="space-y-4">
          <AdminPricingPage />
        </TabsContent>

        {/* Maladies (plateforme) */}
        <TabsContent value="diseases" className="space-y-4">
          <AdminDiseasesPage />
        </TabsContent>

        {/* Étiquettes (plateforme) */}
        <TabsContent value="labels" className="space-y-4">
          <AdminLabelTemplates />
        </TabsContent>
      </Tabs>

      {/* Floating back-to-menu button (visible on scroll) */}
      {showBackTop && (
        <Button
          onClick={scrollToMenu}
          size="icon"
          className="fixed bottom-24 end-4 z-50 h-12 w-12 rounded-full shadow-lg md:bottom-8"
          aria-label="Retour au menu principal"
        >
          <ArrowUp className="h-5 w-5" />
        </Button>
      )}
    </div>
  );
}

