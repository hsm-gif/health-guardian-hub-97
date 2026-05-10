import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CalendarIcon, Stethoscope, CheckCircle2 } from "lucide-react";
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

export const Route = createFileRoute("/book/$doctorId")({
  component: BookPage,
});

type DoctorInfo = {
  full_name: string | null;
  specialty: string | null;
  clinic_name: string | null;
  clinic_address: string | null;
  phone: string | null;
};

const TIME_SLOTS = [
  "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
  "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00",
];

function BookPage() {
  const { doctorId } = Route.useParams();
  const { t, dir } = useI18n();
  const [doctor, setDoctor] = useState<DoctorInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState<Date | undefined>();
  const [time, setTime] = useState<string>("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, specialty, clinic_name, clinic_address, phone")
        .eq("id", doctorId)
        .maybeSingle();
      setDoctor(data);
      setLoading(false);
    })();
  }, [doctorId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !time || !name.trim() || !phone.trim()) {
      toast.error(t("error"));
      return;
    }
    setSubmitting(true);
    const [h, m] = time.split(":").map(Number);
    const requested = new Date(date);
    requested.setHours(h, m, 0, 0);

    const { error } = await supabase.from("appointments").insert({
      doctor_id: doctorId,
      patient_name: name.trim(),
      patient_phone: phone.trim(),
      patient_email: email.trim() || null,
      reason: reason.trim() || null,
      requested_at: requested.toISOString(),
      status: "pending",
    });
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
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
    <div className="min-h-screen bg-muted/20" dir={dir}>
      <header className="border-b bg-background">
        <div className="container mx-auto flex h-14 items-center px-4">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <Stethoscope className="h-5 w-5 text-primary" />
            <span>{t("app_name")}</span>
          </Link>
        </div>
      </header>

      <main className="container mx-auto max-w-2xl px-4 py-8">
        <div className="mb-6 rounded-2xl border bg-card p-6 shadow-sm">
          <p className="text-sm text-muted-foreground">{t("booking_for")}</p>
          <h1 className="mt-1 text-2xl font-bold">
            {doctor.full_name || t("doctor")}
          </h1>
          {doctor.specialty && (
            <p className="text-muted-foreground">{doctor.specialty}</p>
          )}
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

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("patient_name")} *</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
              </div>
              <div className="space-y-2">
                <Label>{t("patient_phone")} *</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} required maxLength={30} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("email")}</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={150} />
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
                      onSelect={setDate}
                      disabled={(d) => d < new Date(new Date().setHours(0, 0, 0, 0))}
                      initialFocus
                      className="p-3 pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2">
                <Label>{t("pick_time")} *</Label>
                <div className="grid grid-cols-3 gap-2">
                  {TIME_SLOTS.map((slot) => (
                    <Button
                      key={slot}
                      type="button"
                      size="sm"
                      variant={time === slot ? "default" : "outline"}
                      onClick={() => setTime(slot)}
                    >
                      {slot}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("reason")}</Label>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} />
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? t("loading") : t("submit_request")}
            </Button>
          </form>
        )}
      </main>
    </div>
  );
}
