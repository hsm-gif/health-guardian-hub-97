import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ImagePlus,
  X,
  Loader2,
  ExternalLink,
  Plus,
  Trash2,
  Save,
  MapPin,
  CalendarDays,
  ListOrdered,
  Users,
  Package,
  FileText,
  BarChart3,
  FileSignature,
  Code2,
  DollarSign,
  Pill,
  Tag,
  ArrowUp,
  Sparkles,
  Mail,
} from "lucide-react";
import { LoadingState } from "@/components/common/PageStates";

// Platform tabs, loaded when opened.
const AdminBillingCodes = lazy(() =>
  import("@/components/admin/BillingCodes").then((m) => ({ default: m.AdminBillingCodes })),
);
const AdminPricingPage = lazy(() =>
  import("@/components/admin/Pricing").then((m) => ({ default: m.AdminPricingPage })),
);
const AdminDiseasesPage = lazy(() =>
  import("@/components/admin/Diseases").then((m) => ({ default: m.AdminDiseasesPage })),
);
const AdminLabelTemplates = lazy(() =>
  import("@/components/admin/LabelTemplates").then((m) => ({ default: m.AdminLabelTemplates })),
);
import { TasksManager } from "@/components/clinic/TasksManager";
import { RoomsManager } from "@/components/clinic/RoomsManager";
import { SmsManager } from "@/components/clinic/SmsManager";
import { WilayaSelect } from "@/components/common/WilayaSelect";
import { useI18n, fmt } from "@/lib/i18n";
import { CommuneSelect } from "@/components/common/CommuneSelect";
import { formatDateTime } from "@/lib/format";
import { codeLabel } from "@/lib/status-labels";
import { InviteDialog } from "@/components/common/InviteDialog";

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
  commune_id: number | null;
  city: string;
  country: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  phone_country_code: string;
  email: string;
  website: string;
  hours: Record<string, string>;
  ai_enabled: boolean;
  ai_updated_at: string | null;
  ai_updated_by: string | null;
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
  mon: "common_day_mon",
  tue: "common_day_tue",
  wed: "common_day_wed",
  thu: "common_day_thu",
  fri: "common_day_fri",
  sat: "common_day_sat",
  sun: "common_day_sun",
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
  const { t, lang } = useI18n();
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
  const [inviteOpen, setInviteOpen] = useState(false);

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
          .from("public_profiles")
          .select("id, full_name, avatar_url")
          .in("id", ids);
        const byId = new Map((profs || []).map((p) => [p.id, p]));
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
    if (!slug) return toast.error(t("cm_slug_invalid"));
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
    toast.success(t("cm_created"));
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
    toast.success(t("saved"));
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
    saveClinic({ [field]: arr });
  }

  function removeTag(field: "specialties" | "equipment", val: string) {
    if (!clinic) return;
    saveClinic({ [field]: clinic[field].filter((v) => v !== val) });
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
    if (!confirm(t("cm_confirm_delete_service"))) return;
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
        if (error.message?.includes("user_not_found")) return toast.error(t("cm_user_not_found"));
        return toast.error(error.message);
      }
    }
    toast.success(t("cm_member_added"));
    setMemberOpen(false);
    setMemberEmail("");
    loadClinic();
  }

  async function removeMember(memberId: string, userId: string) {
    if (clinic && userId === clinic.owner_id) {
      return toast.error(t("cm_cannot_remove_owner"));
    }
    if (!confirm(t("cm_confirm_remove_member"))) return;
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
            <h1 className="text-xl font-semibold">{t("cm_create_title")}</h1>
            <p className="text-sm text-muted-foreground">{t("cm_create_desc")}</p>
            <div className="space-y-2">
              <Label>{t("cm_name")}</Label>
              <Input
                aria-label={t("cm_name")}
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (!newSlug) setNewSlug(slugify(e.target.value));
                }}
                placeholder={t("cm_name_placeholder")}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("cm_slug")}</Label>
              <div className="flex items-center gap-1 text-sm">
                <span className="text-muted-foreground">/clinic/</span>
                <Input
                  aria-label={t("cm_slug")}
                  value={newSlug}
                  onChange={(e) => setNewSlug(slugify(e.target.value))}
                  placeholder="cabinet-ahmed"
                />
              </div>
            </div>
            <Button onClick={createClinic} disabled={saving || !newName.trim()} className="w-full">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : t("common_create")}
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
            {t("clinic_public_page")} <code>/clinic/{clinic.slug}</code>
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/clinic/$slug" params={{ slug: clinic.slug }} target="_blank">
            <ExternalLink className="h-4 w-4" /> {t("cm_view_page")}
          </Link>
        </Button>
      </div>

      {/* Opérations de la clinique — accès rapide */}
      <Card>
        <CardContent className="p-4">
          <h3 className="mb-3 text-sm font-semibold text-muted-foreground">{t("cm_operations")}</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {[
              { to: "/clinic/analytics", label: t("cm_kpis"), icon: BarChart3 },
              { to: "/appointments", label: t("appointments"), icon: CalendarDays },
              { to: "/clinic/queue", label: t("nav_queue"), icon: ListOrdered },
              { to: "/patients", label: t("patients"), icon: Users },
              { to: "/clinic/inventory", label: t("stock"), icon: Package },
              { to: "/settings/prescription", label: t("prescriptions"), icon: FileSignature },
              { to: "/lab/invoices", label: t("lab_invoices"), icon: FileText },
              { to: "/clinic/analytics", label: t("nav_lab_samples"), icon: BarChart3 },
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
            <TabsTrigger value="info" className="shrink-0">
              {t("cm_tab_info")}
            </TabsTrigger>
            <TabsTrigger value="media" className="shrink-0">
              {t("cm_tab_media")}
            </TabsTrigger>
            <TabsTrigger value="specs" className="shrink-0">
              {t("cm_tab_specialties")}
            </TabsTrigger>
            <TabsTrigger value="services" className="shrink-0">
              {t("services")}
            </TabsTrigger>
            <TabsTrigger value="hours" className="shrink-0">
              {t("cm_tab_hours")}
            </TabsTrigger>
            <TabsTrigger value="location" className="shrink-0">
              {t("cm_tab_location")}
            </TabsTrigger>
            <TabsTrigger value="members" className="shrink-0">
              {t("cm_tab_team")}
            </TabsTrigger>
            <TabsTrigger value="tasks" className="shrink-0">
              {t("cm_tab_tasks")}
            </TabsTrigger>
            <TabsTrigger value="rooms" className="shrink-0">
              {t("cm_tab_rooms")}
            </TabsTrigger>
            <TabsTrigger value="sms" className="shrink-0">
              SMS
            </TabsTrigger>
            <TabsTrigger value="ai" className="shrink-0 gap-1">
              <Sparkles className="h-3.5 w-3.5" />
              {t("cm_tab_ai")}
            </TabsTrigger>
            <TabsTrigger value="billing" className="shrink-0 gap-1">
              <Code2 className="h-3.5 w-3.5" />
              {t("billing_codes")}
            </TabsTrigger>
            <TabsTrigger value="pricing" className="shrink-0 gap-1">
              <DollarSign className="h-3.5 w-3.5" />
              {t("landing_nav_pricing")}
            </TabsTrigger>
            <TabsTrigger value="diseases" className="shrink-0 gap-1">
              <Pill className="h-3.5 w-3.5" />
              {t("admin_diseases")}
            </TabsTrigger>
            <TabsTrigger value="labels" className="shrink-0 gap-1">
              <Tag className="h-3.5 w-3.5" />
              {t("cm_tab_labels")}
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Infos */}
        <TabsContent value="info" className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>{t("common_name")}</Label>
                  <Input
                    aria-label={t("common_name")}
                    value={clinic.name}
                    onChange={(e) => setClinic({ ...clinic, name: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("cm_slug_label")}</Label>
                  <Input
                    aria-label={t("cm_slug_label")}
                    value={clinic.slug}
                    onChange={(e) => setClinic({ ...clinic, slug: slugify(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>{t("phone")}</Label>
                  <div className="flex gap-2">
                    <Input
                      aria-label={t("phone")}
                      className="w-20"
                      placeholder="+213"
                      value={clinic.phone_country_code || ""}
                      onChange={(e) => setClinic({ ...clinic, phone_country_code: e.target.value })}
                    />
                    <Input
                      aria-label={t("phone")}
                      value={clinic.phone || ""}
                      onChange={(e) => setClinic({ ...clinic, phone: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <Label>{t("common_email")}</Label>
                  <Input
                    aria-label={t("common_email")}
                    type="email"
                    value={clinic.email || ""}
                    onChange={(e) => setClinic({ ...clinic, email: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>{t("cm_website")}</Label>
                  <Input
                    aria-label={t("cm_website")}
                    value={clinic.website || ""}
                    onChange={(e) => setClinic({ ...clinic, website: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>{t("landing_nav_about")}</Label>
                  <Textarea
                    aria-label={t("landing_nav_about")}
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
                <Save className="h-4 w-4" /> {t("save")}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Médias */}
        <TabsContent value="media" className="space-y-4">
          <Card>
            <CardContent className="space-y-6 p-6">
              <div>
                <Label>{t("cm_logo")}</Label>
                <div className="mt-2 flex items-center gap-3">
                  {clinic.logo_url && (
                    <img
                      src={clinic.logo_url}
                      alt=""
                      className="h-16 w-16 rounded-lg object-cover"
                    />
                  )}
                  <input
                    ref={logoInput}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => e.target.files && uploadFiles(e.target.files, "logo")}
                  />
                  <Button variant="outline" size="sm" onClick={() => logoInput.current?.click()}>
                    <ImagePlus className="h-4 w-4" /> {t("common_change")}
                  </Button>
                </div>
              </div>

              <div>
                <Label>{t("cm_cover")}</Label>
                <div className="mt-2 space-y-2">
                  {clinic.cover_image && (
                    <img
                      src={clinic.cover_image}
                      alt=""
                      className="h-32 w-full rounded-lg object-cover"
                    />
                  )}
                  <input
                    ref={coverInput}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => e.target.files && uploadFiles(e.target.files, "cover")}
                  />
                  <Button variant="outline" size="sm" onClick={() => coverInput.current?.click()}>
                    <ImagePlus className="h-4 w-4" /> {t("common_change")}
                  </Button>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <Label>{fmt(t("clinic_gallery_n"), { n: clinic.images?.length || 0 })}</Label>
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => e.target.files && uploadFiles(e.target.files, "images")}
                  />
                  <Button size="sm" onClick={() => fileInput.current?.click()}>
                    <ImagePlus className="h-4 w-4" /> {t("common_add")}
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(clinic.images || []).map((url) => (
                    <div
                      key={url}
                      className="group relative aspect-square overflow-hidden rounded-lg bg-muted"
                    >
                      <img src={url} alt="" className="h-full w-full object-cover" />
                      <button
                        aria-label={t("a11y_remove")}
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
                <Label>{t("cm_tab_specialties")}</Label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {clinic.specialties?.map((s) => (
                    <Badge key={s} variant="secondary" className="gap-1">
                      {s}
                      <button
                        aria-label={t("a11y_remove")}
                        onClick={() => removeTag("specialties", s)}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <Input
                    aria-label={t("cm_tab_specialties")}
                    value={tagInput.spec}
                    onChange={(e) => setTagInput({ ...tagInput, spec: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        addTag("specialties", tagInput.spec);
                        setTagInput({ ...tagInput, spec: "" });
                      }
                    }}
                    placeholder={t("cm_specialties_placeholder")}
                  />
                  <Button
                    onClick={() => {
                      addTag("specialties", tagInput.spec);
                      setTagInput({ ...tagInput, spec: "" });
                    }}
                  >
                    {t("common_add")}
                  </Button>
                </div>
              </div>

              <div>
                <Label>{t("cm_equipment")}</Label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {clinic.equipment?.map((s) => (
                    <Badge key={s} variant="outline" className="gap-1">
                      {s}
                      <button
                        aria-label={t("a11y_remove")}
                        onClick={() => removeTag("equipment", s)}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <Input
                    aria-label={t("cm_equipment")}
                    value={tagInput.eq}
                    onChange={(e) => setTagInput({ ...tagInput, eq: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        addTag("equipment", tagInput.eq);
                        setTagInput({ ...tagInput, eq: "" });
                      }
                    }}
                    placeholder={t("cm_equipment_placeholder")}
                  />
                  <Button
                    onClick={() => {
                      addTag("equipment", tagInput.eq);
                      setTagInput({ ...tagInput, eq: "" });
                    }}
                  >
                    {t("common_add")}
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
                <h3 className="font-semibold">{t("cm_services_prices")}</h3>
                <Dialog
                  open={svcOpen}
                  onOpenChange={(o) => {
                    setSvcOpen(o);
                    if (!o) setSvcEdit(null);
                  }}
                >
                  <DialogTrigger asChild>
                    <Button size="sm" onClick={() => setSvcEdit({ active: true, currency: "DZD" })}>
                      <Plus className="h-4 w-4" /> {t("cm_service")}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{svcEdit?.id ? t("edit") : t("st_new")} service</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                      <div>
                        <Label>{t("common_name")}</Label>
                        <Input
                          aria-label={t("common_name")}
                          value={svcEdit?.name || ""}
                          onChange={(e) => setSvcEdit({ ...svcEdit, name: e.target.value })}
                        />
                      </div>
                      <div>
                        <Label>{t("description")}</Label>
                        <Textarea
                          aria-label={t("description")}
                          value={svcEdit?.description || ""}
                          onChange={(e) => setSvcEdit({ ...svcEdit, description: e.target.value })}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <Label>{t("common_price")}</Label>
                          <Input
                            aria-label={t("common_price")}
                            type="number"
                            value={svcEdit?.price ?? ""}
                            onChange={(e) =>
                              setSvcEdit({ ...svcEdit, price: Number(e.target.value) })
                            }
                          />
                        </div>
                        <div>
                          <Label>{t("currency")}</Label>
                          <Input
                            aria-label={t("currency")}
                            value={svcEdit?.currency || "DZD"}
                            onChange={(e) => setSvcEdit({ ...svcEdit, currency: e.target.value })}
                          />
                        </div>
                        <div>
                          <Label>{t("tc_duration_min")}</Label>
                          <Input
                            aria-label={t("tc_duration_min")}
                            type="number"
                            value={svcEdit?.duration_minutes ?? ""}
                            onChange={(e) =>
                              setSvcEdit({ ...svcEdit, duration_minutes: Number(e.target.value) })
                            }
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          aria-label={t("active")}
                          checked={svcEdit?.active ?? true}
                          onCheckedChange={(v) => setSvcEdit({ ...svcEdit, active: v })}
                        />
                        <Label>{t("active")}</Label>
                      </div>
                      <Button onClick={saveService} className="w-full">
                        {t("save")}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("common_name")}</TableHead>
                    <TableHead>{t("common_price")}</TableHead>
                    <TableHead>{t("duration")}</TableHead>
                    <TableHead>{t("dash_status")}</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {services.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-sm text-muted-foreground">
                        {t("cm_no_service")}
                      </TableCell>
                    </TableRow>
                  )}
                  {services.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell>
                        {s.price} {s.currency}
                      </TableCell>
                      <TableCell>
                        {s.duration_minutes ? `${s.duration_minutes} min` : "—"}
                      </TableCell>
                      <TableCell>
                        {s.active ? (
                          <Badge>{t("active")}</Badge>
                        ) : (
                          <Badge variant="outline">{t("inactive")}</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSvcEdit(s);
                            setSvcOpen(true);
                          }}
                        >
                          {t("edit")}
                        </Button>
                        <Button
                          aria-label={t("delete")}
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteService(s.id)}
                        >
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
                  <Label>{t(DAY_LABELS[d])}</Label>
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
                <Save className="h-4 w-4" /> {t("save")}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Location */}
        <TabsContent value="location" className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-6">
              <div>
                <Label>{t("address")}</Label>
                <Input
                  aria-label={t("address")}
                  value={clinic.address || ""}
                  onChange={(e) => setClinic({ ...clinic, address: e.target.value })}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <Label>{t("wilaya_label")}</Label>
                  <WilayaSelect
                    value={clinic.wilaya_code}
                    onChange={(code) =>
                      setClinic({ ...clinic, wilaya_code: code, commune_id: null })
                    }
                  />
                </div>
                <div>
                  <Label>{t("commune_label")}</Label>
                  <CommuneSelect
                    wilayaCode={clinic.wilaya_code}
                    value={clinic.commune_id}
                    onChange={(id) => setClinic({ ...clinic, commune_id: id })}
                  />
                </div>
                <div>
                  <Label>{t("cm_city")}</Label>
                  <Input
                    aria-label={t("cm_city")}
                    value={clinic.city || ""}
                    onChange={(e) => setClinic({ ...clinic, city: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("cart_country")}</Label>
                  <Input
                    aria-label={t("cart_country")}
                    value={clinic.country || ""}
                    onChange={(e) => setClinic({ ...clinic, country: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("cm_latitude")}</Label>
                  <Input
                    aria-label={t("cm_latitude")}
                    type="number"
                    step="0.000001"
                    value={clinic.lat ?? ""}
                    onChange={(e) =>
                      setClinic({ ...clinic, lat: e.target.value ? Number(e.target.value) : null })
                    }
                  />
                </div>
                <div>
                  <Label>{t("cm_longitude")}</Label>
                  <Input
                    aria-label={t("cm_longitude")}
                    type="number"
                    step="0.000001"
                    value={clinic.lng ?? ""}
                    onChange={(e) =>
                      setClinic({ ...clinic, lng: e.target.value ? Number(e.target.value) : null })
                    }
                  />
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!navigator.geolocation) return toast.error(t("cm_geo_unavailable"));
                  navigator.geolocation.getCurrentPosition(
                    (pos) =>
                      setClinic({ ...clinic, lat: pos.coords.latitude, lng: pos.coords.longitude }),
                    () => toast.error(t("cm_geo_failed")),
                  );
                }}
              >
                <MapPin className="h-4 w-4" /> {t("cm_use_my_position")}
              </Button>
              <div>
                <Button
                  onClick={() =>
                    saveClinic({
                      address: clinic.address,
                      wilaya_code: clinic.wilaya_code,
                      commune_id: clinic.commune_id,
                      city: clinic.city,
                      country: clinic.country,
                      lat: clinic.lat,
                      lng: clinic.lng,
                    })
                  }
                  disabled={saving}
                >
                  <Save className="h-4 w-4" /> {t("save")}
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
                <h3 className="font-semibold">
                  {t("cm_team")} ({members.length})
                </h3>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setInviteOpen(true)}>
                    <Mail className="h-4 w-4" /> {t("inv_invite")}
                  </Button>
                  <InviteDialog
                    open={inviteOpen}
                    onOpenChange={setInviteOpen}
                    roles={["nurse", "clinic_staff"]}
                    clinicId={clinic.id}
                    onInvited={loadClinic}
                  />
                  <Dialog open={memberOpen} onOpenChange={setMemberOpen}>
                    <DialogTrigger asChild>
                      <Button size="sm">
                        <Plus className="h-4 w-4" /> {t("cm_member")}
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>{t("cm_add_member")}</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-3">
                        <div>
                          <Label>{t("cm_member_email")}</Label>
                          <Input
                            aria-label={t("cm_member_email")}
                            value={memberEmail}
                            onChange={(e) => setMemberEmail(e.target.value)}
                            placeholder="membre@exemple.com"
                          />
                          <p className="mt-1 text-xs text-muted-foreground">
                            {t("cm_member_must_exist")}
                          </p>
                        </div>
                        <div>
                          <Label>{t("tc_guest_role")}</Label>
                          <Select
                            value={memberRole}
                            onValueChange={(v) => setMemberRole(v as Member["role"])}
                          >
                            <SelectTrigger aria-label={t("tc_guest_role")}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="admin">{t("cm_role_admin")}</SelectItem>
                              <SelectItem value="manager">{t("cm_role_manager")}</SelectItem>
                              <SelectItem value="staff">{t("cm_role_staff")}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <Button onClick={addMember} className="w-full">
                          {t("common_add")}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("common_name")}</TableHead>
                    <TableHead>{t("tc_guest_role")}</TableHead>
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
                          {codeLabel(t, "cm_role_", m.role)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        {m.role !== "super_admin" && (
                          <Button
                            aria-label={t("delete")}
                            variant="ghost"
                            size="sm"
                            onClick={() => removeMember(m.id, m.user_id)}
                          >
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

        {/* IA clinique (É4) : interrupteur par clinique */}
        <TabsContent value="ai" className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-semibold">{t("cm_ai_title")}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{t("cm_ai_desc")}</p>
                </div>
                <Switch
                  checked={clinic.ai_enabled}
                  disabled={saving}
                  onCheckedChange={(v) =>
                    saveClinic({
                      ai_enabled: v,
                      ai_updated_at: new Date().toISOString(),
                      ai_updated_by: user?.id ?? null,
                    })
                  }
                  aria-label={t("cm_ai_title")}
                />
              </div>
              <p className="text-sm">
                {clinic.ai_enabled ? t("cm_ai_on") : t("cm_ai_off")}
                {clinic.ai_updated_at && (
                  <span className="text-muted-foreground">
                    {" · "}
                    {fmt(t("cm_ai_changed"), { date: formatDateTime(clinic.ai_updated_at, lang) })}
                  </span>
                )}
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Codes d'actes (plateforme) */}
        <TabsContent value="billing" className="space-y-4">
          <Suspense fallback={<LoadingState />}>
            <AdminBillingCodes />
          </Suspense>
        </TabsContent>

        {/* Tarifs services (plateforme) */}
        <TabsContent value="pricing" className="space-y-4">
          <Suspense fallback={<LoadingState />}>
            <AdminPricingPage />
          </Suspense>
        </TabsContent>

        {/* Maladies (plateforme) */}
        <TabsContent value="diseases" className="space-y-4">
          <Suspense fallback={<LoadingState />}>
            <AdminDiseasesPage />
          </Suspense>
        </TabsContent>

        {/* Étiquettes (plateforme) */}
        <TabsContent value="labels" className="space-y-4">
          <Suspense fallback={<LoadingState />}>
            <AdminLabelTemplates />
          </Suspense>
        </TabsContent>
      </Tabs>

      {/* Floating back-to-menu button (visible on scroll) */}
      {showBackTop && (
        <Button
          onClick={scrollToMenu}
          size="icon"
          className="fixed bottom-24 end-4 z-50 h-12 w-12 rounded-full shadow-lg md:bottom-8"
          aria-label={t("common_back_to_menu")}
        >
          <ArrowUp className="h-5 w-5" />
        </Button>
      )}
    </div>
  );
}
