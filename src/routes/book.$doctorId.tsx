import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  CalendarIcon,
  Stethoscope,
  CheckCircle2,
  Home,
  FlaskConical,
  Ambulance,
  Truck,
  MapPin,
  Video,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { getDoctorSlots } from "@/lib/slots.functions";
import { localDate } from "@/lib/slots";
import { localeFor } from "@/lib/format";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ClinicMap, getCurrentPosition } from "@/components/LazyClinicMap";
import {
  haversineKm,
  estimateMinutes,
  estimatePrice,
  formatMoney,
  type PricingRule,
} from "@/lib/distance";

import { withPublicLayout } from "@/components/layout/PublicLayout";
export const Route = createFileRoute("/book/$doctorId")({
  component: withPublicLayout(BookPage, { footer: false }),
});

type DoctorInfo = {
  full_name: string | null;
  specialty: string | null;
  clinic_name: string | null;
  clinic_address: string | null;
  phone: string | null;
  clinic_lat: number | null;
  clinic_lng: number | null;
};

type ServiceType =
  | "clinic_visit"
  | "teleconsultation"
  | "home_visit"
  | "sample_collection"
  | "ambulance_emergency"
  | "ambulance_regular";

const SERVICE_OPTIONS: { value: ServiceType; icon: any }[] = [
  { value: "clinic_visit", icon: Stethoscope },
  { value: "teleconsultation", icon: Video },
  { value: "home_visit", icon: Home },
  { value: "sample_collection", icon: FlaskConical },
  { value: "ambulance_emergency", icon: Ambulance },
  { value: "ambulance_regular", icon: Truck },
];

/** Slot times are shown in Algerian time, wherever the visitor is. */
const slotTime = (iso: string, lang: Parameters<typeof localeFor>[0]) =>
  new Date(iso).toLocaleTimeString(localeFor(lang), {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Algiers",
  });

function BookPage() {
  const { doctorId } = Route.useParams();
  const { t, lang } = useI18n();
  const [doctor, setDoctor] = useState<DoctorInfo | null>(null);
  const [rules, setRules] = useState<PricingRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const [serviceType, setServiceType] = useState<ServiceType>("clinic_visit");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [address, setAddress] = useState("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [date, setDate] = useState<Date | undefined>();
  const [slot, setSlot] = useState<string>("");
  const [reasonId, setReasonId] = useState<string>("");

  // Free slots (doctor's hours minus booked times), refreshed live when anyone books.
  const slotsFn = useServerFn(getDoctorSlots);
  const [reasonMinutes, setReasonMinutes] = useState<number | undefined>();
  const slotsQ = useQuery({
    queryKey: ["doctor-slots", doctorId, reasonMinutes],
    queryFn: () => slotsFn({ data: { doctorId, durationMinutes: reasonMinutes } }),
  });
  const freeSlots = slotsQ.data?.slots ?? [];
  const reasons = slotsQ.data?.reasons ?? [];
  const freeDays = useMemo(
    () => new Set(freeSlots.map((s) => localDate(new Date(s)))),
    [freeSlots],
  );
  const daySlots = date
    ? freeSlots.filter((s) => localDate(new Date(s)) === format(date, "yyyy-MM-dd"))
    : [];

  useEffect(() => {
    const channel = supabase
      .channel(`booked-slots-${doctorId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "booked_slots", filter: `doctor_id=eq.${doctorId}` },
        () => slotsQ.refetch(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId]);

  // The chosen slot was just taken by someone else.
  useEffect(() => {
    if (slot && slotsQ.data && !freeSlots.includes(slot)) {
      setSlot("");
      toast.warning(t("slot_just_taken"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotsQ.data]);

  useEffect(() => {
    (async () => {
      const [{ data: prof }, { data: pr }] = await Promise.all([
        supabase
          .from("public_profiles" as never)
          .select("full_name, specialty, clinic_name, clinic_address, clinic_lat, clinic_lng")
          .eq("id", doctorId)
          .maybeSingle(),
        supabase.from("pricing_rules").select("*").eq("active", true),
      ]);
      setDoctor(prof as unknown as DoctorInfo);
      setRules((pr ?? []) as PricingRule[]);
      setLoading(false);
    })();
  }, [doctorId]);

  const rule = useMemo(
    () => rules.find((r) => r.service_type === serviceType),
    [rules, serviceType],
  );

  const distanceKm = useMemo(() => {
    if (!location || !doctor || doctor.clinic_lat == null || doctor.clinic_lng == null) return 0;
    return haversineKm({ lat: doctor.clinic_lat, lng: doctor.clinic_lng }, location);
  }, [location, doctor]);

  const minutes = estimateMinutes(distanceKm);
  const price = estimatePrice(rule, distanceKm, minutes);
  const needsLocation = serviceType !== "clinic_visit" && serviceType !== "teleconsultation";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slot || !name.trim() || !phone.trim()) {
      toast.error(t("error"));
      return;
    }
    if (needsLocation && !location) {
      toast.error(t("pick_location_on_map"));
      return;
    }
    setSubmitting(true);
    const chosenReason = reasons.find((r) => r.id === reasonId);

    const { error } = await supabase.from("appointments").insert({
      doctor_id: doctorId,
      patient_name: name.trim(),
      patient_phone: phone.trim(),
      patient_email: email.trim() || null,
      reason: reason.trim() || null,
      requested_at: slot,
      consultation_reason_id: chosenReason?.id ?? null,
      duration_minutes: chosenReason?.duration_minutes ?? null,
      status: "pending",
      service_type: serviceType,
      patient_address: needsLocation ? address.trim() || null : null,
      patient_lat: needsLocation ? (location?.lat ?? null) : null,
      patient_lng: needsLocation ? (location?.lng ?? null) : null,
      distance_km: needsLocation && distanceKm ? distanceKm : null,
      estimated_minutes: needsLocation && minutes ? minutes : null,
      estimated_price: needsLocation && price.total ? price.total : null,
      currency: price.currency,
    });
    setSubmitting(false);
    if (error) {
      if (error.message.includes("SLOT_TAKEN")) {
        toast.error(t("slot_just_taken"));
        setSlot("");
        slotsQ.refetch();
      } else if (error.message.includes("err_rate_limited")) {
        toast.error(t("err_rate_limited"));
      } else toast.error(error.message);
      return;
    }
    toast.success(t("request_sent"));
    setDone(true);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        {t("loading")}
      </div>
    );
  }

  if (!doctor) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <p className="text-lg">{t("error")}</p>
          <Button asChild variant="outline" className="mt-4">
            <Link to="/">{t("back")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-muted/20">
      <div className="container mx-auto max-w-2xl px-4 py-8">
        <div className="mb-6 rounded-2xl border bg-card p-6 shadow-sm">
          <p className="text-sm text-muted-foreground">{t("booking_for")}</p>
          <h1 className="mt-1 text-2xl font-bold">{doctor.full_name || t("doctor")}</h1>
          {doctor.specialty && <p className="text-muted-foreground">{doctor.specialty}</p>}
          {doctor.clinic_name && (
            <p className="mt-2 text-sm">
              <span className="font-medium">{t("clinic")}:</span> {doctor.clinic_name}
            </p>
          )}
          {doctor.clinic_address && (
            <p className="text-sm text-muted-foreground">{doctor.clinic_address}</p>
          )}
        </div>

        {done ? (
          <div className="rounded-2xl border bg-card p-8 text-center shadow-sm">
            <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
            <p className="mt-4 text-lg font-medium">{t("request_sent")}</p>
            <Button asChild variant="outline" className="mt-6">
              <Link to="/">{t("back")}</Link>
            </Button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border bg-card p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold">{t("request_appointment")}</h2>

            <div>
              <Label className="mb-2 block">{t("request_service")}</Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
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
                    <Icon className="h-5 w-5" />
                    <span>{t(`service_${value}`)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("patient_name")} *</Label>
                <Input
                  aria-label={t("patient_name")}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={100}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("patient_phone")} *</Label>
                <Input
                  aria-label={t("patient_phone")}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  maxLength={30}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("email")}</Label>
              <Input
                aria-label={t("email")}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={150}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("pick_date")} *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-start font-normal",
                        !date && "text-muted-foreground",
                      )}
                    >
                      <CalendarIcon className="me-2 h-4 w-4" />
                      {date ? format(date, "PPP") : t("pick_date")}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={date}
                      onSelect={(d) => {
                        setDate(d);
                        setSlot("");
                      }}
                      disabled={(d) => !freeDays.has(format(d, "yyyy-MM-dd"))}
                      initialFocus
                      className="p-3 pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2">
                <Label>{t("pick_time")} *</Label>
                {!date ? (
                  <p className="text-sm text-muted-foreground">
                    {slotsQ.isLoading
                      ? t("loading")
                      : freeSlots.length
                        ? t("slots_pick_day")
                        : t("slots_none")}
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {daySlots.map((s) => (
                      <Button
                        key={s}
                        type="button"
                        size="sm"
                        variant={slot === s ? "default" : "outline"}
                        onClick={() => setSlot(s)}
                      >
                        <span className="num-ltr">{slotTime(s, lang)}</span>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {reasons.length > 0 && (
              <div className="space-y-2">
                <Label>{t("slots_reason")}</Label>
                <Select
                  value={reasonId}
                  onValueChange={(v) => {
                    const r = reasons.find((x) => x.id === v);
                    setReasonId(v);
                    setReasonMinutes(r?.duration_minutes);
                    setSlot("");
                    if (r && !reason.trim())
                      setReason(lang === "ar" ? r.label_ar || r.label : r.label);
                  }}
                >
                  <SelectTrigger aria-label={t("slots_reason")}>
                    <SelectValue placeholder={t("slots_reason_pick")} />
                  </SelectTrigger>
                  <SelectContent>
                    {reasons.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {lang === "ar" ? r.label_ar || r.label : r.label} · {r.duration_minutes} min
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label>{t("reason")}</Label>
              <Textarea
                aria-label={t("reason")}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                rows={3}
              />
            </div>

            {needsLocation && (
              <>
                <div className="space-y-2">
                  <Label>{t("patient_address")}</Label>
                  <Input
                    aria-label={t("patient_address")}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    maxLength={200}
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>{t("pick_location_on_map")} *</Label>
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
                      doctor.clinic_lat != null && doctor.clinic_lng != null
                        ? [
                            {
                              id: "clinic",
                              lat: doctor.clinic_lat,
                              lng: doctor.clinic_lng,
                              label: doctor.clinic_name || doctor.full_name || t("clinic_location"),
                            },
                          ]
                        : []
                    }
                    defaultCenter={
                      doctor.clinic_lat != null && doctor.clinic_lng != null
                        ? { lat: doctor.clinic_lat, lng: doctor.clinic_lng }
                        : undefined
                    }
                    height={280}
                  />
                  {doctor.clinic_lat == null && (
                    <p className="text-xs text-destructive">{t("no_clinic_location")}</p>
                  )}
                </div>

                {rule ? (
                  <div className="rounded-md border bg-muted/30 p-4 grid gap-2 sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-muted-foreground">{t("distance")}</p>
                      <p className="font-semibold">
                        {distanceKm.toFixed(1)} {t("km")}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{t("estimated_duration")}</p>
                      <p className="font-semibold">
                        {minutes} {t("minutes")}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{t("estimated_price")}</p>
                      <p className="font-semibold text-primary text-lg">
                        {formatMoney(price.total, price.currency)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("no_pricing")}</p>
                )}
              </>
            )}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? t("loading") : t("submit_request")}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
