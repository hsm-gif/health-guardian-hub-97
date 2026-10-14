import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Ambulance,
  Home,
  FlaskConical,
  Stethoscope,
  Truck,
  MapPin,
  XCircle,
  Send,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ClinicMap, getCurrentPosition } from "@/components/ClinicMap";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import {
  haversineKm,
  estimateMinutes,
  estimatePrice,
  formatMoney,
  type PricingRule,
} from "@/lib/distance";
import { statusLabel } from "@/lib/status-labels";

type ServiceType =
  | "clinic_visit"
  | "home_visit"
  | "sample_collection"
  | "ambulance_emergency"
  | "ambulance_regular";

const SERVICE_OPTIONS: { value: ServiceType; icon: any }[] = [
  { value: "home_visit", icon: Home },
  { value: "sample_collection", icon: FlaskConical },
  { value: "ambulance_emergency", icon: Ambulance },
  { value: "ambulance_regular", icon: Truck },
  { value: "clinic_visit", icon: Stethoscope },
];

export function ServiceRequestSection({
  doctors,
  diseases,
  patient,
  user,
}: {
  doctors: any[];
  diseases: any[];
  patient: any;
  user: any;
}) {
  const { t, lang } = useI18n();
  const qc = useQueryClient();

  const [doctorId, setDoctorId] = useState("");
  const [serviceType, setServiceType] = useState<ServiceType>("home_visit");
  const [diseaseId, setDiseaseId] = useState("");
  const [reason, setReason] = useState("");
  const [address, setAddress] = useState(patient?.address ?? "");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);

  const sortedDoctors = useMemo(() => {
    const arr = [...doctors];
    if (location) {
      arr.sort((a, b) => {
        const da =
          a.clinic_lat != null && a.clinic_lng != null
            ? haversineKm({ lat: a.clinic_lat, lng: a.clinic_lng }, location)
            : Infinity;
        const db =
          b.clinic_lat != null && b.clinic_lng != null
            ? haversineKm({ lat: b.clinic_lat, lng: b.clinic_lng }, location)
            : Infinity;
        return da - db;
      });
    }
    return arr;
  }, [doctors, location]);

  const doctor = useMemo(
    () => doctors.find((d) => d.id === doctorId),
    [doctors, doctorId],
  );

  const { data: rules = [] } = useQuery({
    queryKey: ["pricing-rules"],
    queryFn: async () => {
      const { data } = await supabase
        .from("pricing_rules")
        .select("*")
        .eq("active", true);
      return (data ?? []) as PricingRule[];
    },
  });

  const rule = rules.find((r) => r.service_type === serviceType);

  const distanceKm =
    location && doctor?.clinic_lat != null && doctor?.clinic_lng != null
      ? haversineKm(
          { lat: doctor.clinic_lat, lng: doctor.clinic_lng },
          location,
        )
      : 0;
  const minutes = estimateMinutes(distanceKm);
  const price = estimatePrice(rule, distanceKm, minutes);

  const { data: requests = [] } = useQuery({
    queryKey: ["my-services", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data } = await supabase
        .from("service_requests")
        .select("*")
        .eq("patient_user_id", user.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!user,
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctorId) {
      toast.error(t("choose_doctor"));
      return;
    }
    if (
      serviceType !== "clinic_visit" &&
      (!location || doctor?.clinic_lat == null)
    ) {
      toast.error(
        location ? t("no_clinic_location") : t("pick_location_on_map"),
      );
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.from("service_requests").insert({
      doctor_id: doctorId,
      patient_id: patient?.id ?? null,
      patient_user_id: user.id,
      service_type: serviceType,
      disease_id: diseaseId || null,
      reason: reason.trim() || null,
      patient_name: patient?.full_name || user?.user_metadata?.full_name || "",
      patient_phone: patient?.phone || user?.user_metadata?.phone || "",
      patient_address: address.trim() || null,
      patient_lat: location?.lat ?? null,
      patient_lng: location?.lng ?? null,
      distance_km: distanceKm || null,
      estimated_minutes: minutes || null,
      estimated_price: price.total || null,
      currency: price.currency,
      status: "pending",
    });
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("service_sent"));
    setReason("");
    setDiseaseId("");
    qc.invalidateQueries({ queryKey: ["my-services"] });
  };

  const cancel = async (id: string) => {
    const { error } = await supabase
      .from("service_requests")
      .update({ status: "cancelled" })
      .eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["my-services"] });
  };

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-4">
        <h2 className="text-lg font-semibold">{t("request_service")}</h2>

        <div className="grid gap-2 sm:grid-cols-3 md:grid-cols-5">
          {SERVICE_OPTIONS.map(({ value, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setServiceType(value)}
              className={`flex flex-col items-center gap-2 rounded-lg border p-3 text-center text-xs transition ${
                serviceType === value
                  ? "border-primary bg-primary-soft text-primary"
                  : "hover:bg-accent"
              }`}
            >
              <Icon className="h-6 w-6" />
              <span>{t(`service_${value}` as any)}</span>
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label>{t("choose_doctor")}</Label>
            <Select value={doctorId} onValueChange={setDoctorId}>
              <SelectTrigger>
                <SelectValue placeholder={t("choose_doctor")} />
              </SelectTrigger>
              <SelectContent>
                {sortedDoctors.map((d) => {
                  const dist =
                    location && d.clinic_lat != null && d.clinic_lng != null
                      ? haversineKm(
                          { lat: d.clinic_lat, lng: d.clinic_lng },
                          location,
                        )
                      : null;
                  return (
                    <SelectItem key={d.id} value={d.id}>
                      {d.full_name || d.id}
                      {d.specialty ? ` — ${d.specialty}` : ""}
                      {dist != null ? ` · ${dist.toFixed(1)} ${t("km")}` : ""}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {diseases.length > 0 && (
            <div>
              <Label>
                {t("disease")}{" "}
                <span className="text-xs text-muted-foreground">
                  ({t("optional")})
                </span>
              </Label>
              <Select value={diseaseId} onValueChange={setDiseaseId}>
                <SelectTrigger>
                  <SelectValue placeholder={t("choose_disease")} />
                </SelectTrigger>
                <SelectContent>
                  {diseases.map((d: any) => (
                    <SelectItem key={d.id} value={d.id}>
                      {lang === "ar" ? d.name_ar : d.name_fr}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div>
            <Label>
              {t("reason")}{" "}
              <span className="text-xs text-muted-foreground">
                ({t("optional")})
              </span>
            </Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
            />
          </div>

          {serviceType !== "clinic_visit" && (
            <>
              <div>
                <Label>{t("patient_address")}</Label>
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>{t("pick_location_on_map")}</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        const p = await getCurrentPosition();
                        setLocation(p);
                      } catch {
                        toast.error(t("error"));
                      }
                    }}
                  >
                    <MapPin className="h-4 w-4" />
                    {t("use_my_location")}
                  </Button>
                </div>
                <ClinicMap
                  value={location}
                  onChange={setLocation}
                  showRouteToFirstMarker
                  markers={
                    doctor?.clinic_lat != null && doctor?.clinic_lng != null
                      ? [
                          {
                            id: "clinic",
                            lat: doctor.clinic_lat,
                            lng: doctor.clinic_lng,
                            label:
                              doctor.clinic_name ||
                              doctor.full_name ||
                              t("clinic_location"),
                          },
                        ]
                      : []
                  }
                  defaultCenter={
                    doctor?.clinic_lat != null && doctor?.clinic_lng != null
                      ? { lat: doctor.clinic_lat, lng: doctor.clinic_lng }
                      : undefined
                  }
                  height={300}
                />
                {doctor && doctor.clinic_lat == null && (
                  <p className="text-xs text-destructive">
                    {t("no_clinic_location")}
                  </p>
                )}
              </div>
            </>
          )}

          {rule ? (
            <div className="rounded-md border bg-muted/30 p-4 grid gap-2 sm:grid-cols-3">
              <Stat
                label={t("distance")}
                value={`${distanceKm.toFixed(1)} ${t("km")}`}
              />
              <Stat
                label={t("estimated_duration")}
                value={`${minutes} ${t("minutes")}`}
              />
              <Stat
                label={t("estimated_price")}
                value={formatMoney(price.total, price.currency)}
                accent
              />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("no_pricing")}</p>
          )}

          <Button type="submit" disabled={submitting} className="w-full">
            <Send className="h-4 w-4" />
            {submitting ? t("loading") : t("send_request")}
          </Button>
        </form>
      </Card>

      <div className="space-y-3">
        <h3 className="font-semibold">{t("my_services")}</h3>
        {requests.length === 0 ? (
          <Card className="p-6 text-center text-muted-foreground">
            {t("no_service_requests")}
          </Card>
        ) : (
          requests.map((r: any) => (
            <Card key={r.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-medium">
                  {t(`service_${r.service_type}` as any)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(r.created_at, lang)}{" "}
                  {r.created_at &&
                    `· ${format(new Date(r.created_at), "HH:mm")}`}
                </p>
                <p className="text-xs">{statusLabel(t, r.status)}</p>
                {r.estimated_price != null && (
                  <p className="text-sm font-medium text-primary">
                    {formatMoney(Number(r.estimated_price), r.currency || "DZD")}
                  </p>
                )}
              </div>
              {r.status === "pending" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => cancel(r.id)}
                >
                  <XCircle className="h-4 w-4" /> {t("cancel_appointment")}
                </Button>
              )}
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`font-semibold ${accent ? "text-primary text-lg" : ""}`}>
        {value}
      </p>
    </div>
  );
}
