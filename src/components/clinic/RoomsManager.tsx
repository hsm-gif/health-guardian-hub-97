import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PatientPicker } from "@/components/patients/PatientPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import { Plus, Trash2, CalendarPlus, Loader2, DoorOpen } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { localeFor } from "@/lib/format";

type Room = { id: string; name: string; type: string; capacity: number; active: boolean };
type Booking = {
  id: string;
  room_id: string;
  doctor_id: string | null;
  patient_name: string | null;
  purpose: string | null;
  starts_at: string;
  ends_at: string;
  status: string;
};

const ROOM_TYPES = [
  { value: "consultation", label: "ca_cat_consultation" },
  { value: "operating_room", label: "rooms_type_surgery" },
  { value: "imaging", label: "rooms_type_imaging" },
  { value: "other", label: "ca_cat_other" },
];

export function RoomsManager({ clinicId }: { clinicId: string }) {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [roomOpen, setRoomOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [roomForm, setRoomForm] = useState({ name: "", type: "consultation", capacity: 1 });
  const [bookingForm, setBookingForm] = useState({
    room_id: "",
    patient_name: "",
    purpose: "",
    starts_at: "",
    ends_at: "",
  });

  useEffect(() => {
    load();
  }, [clinicId]);

  async function load() {
    setLoading(true);
    const [{ data: r }, { data: b }] = await Promise.all([
      supabase.from("clinic_rooms").select("*").eq("clinic_id", clinicId).order("name"),
      supabase
        .from("room_bookings")
        .select("*")
        .eq("clinic_id", clinicId)
        .gte("starts_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString())
        .order("starts_at"),
    ]);
    setRooms((r as Room[]) ?? []);
    setBookings((b as Booking[]) ?? []);
    setLoading(false);
  }

  async function createRoom() {
    if (!roomForm.name.trim()) return;
    const { error } = await supabase.from("clinic_rooms").insert({
      clinic_id: clinicId,
      ...roomForm,
    });
    if (error) return toast.error(error.message);
    toast.success(t("rooms_added"));
    setRoomOpen(false);
    setRoomForm({ name: "", type: "consultation", capacity: 1 });
    load();
  }

  async function deleteRoom(id: string) {
    if (!confirm(t("rooms_confirm_delete"))) return;
    const { error } = await supabase.from("clinic_rooms").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  }

  async function createBooking() {
    if (!user || !bookingForm.room_id || !bookingForm.starts_at || !bookingForm.ends_at) return;
    const { error } = await supabase.from("room_bookings").insert({
      clinic_id: clinicId,
      room_id: bookingForm.room_id,
      doctor_id: user.id,
      patient_name: bookingForm.patient_name || null,
      purpose: bookingForm.purpose || null,
      starts_at: new Date(bookingForm.starts_at).toISOString(),
      ends_at: new Date(bookingForm.ends_at).toISOString(),
      created_by: user.id,
    });
    if (error) return toast.error(error.message);
    toast.success(t("rooms_booked"));
    setBookingOpen(false);
    setBookingForm({ room_id: "", patient_name: "", purpose: "", starts_at: "", ends_at: "" });
    load();
  }

  async function deleteBooking(id: string) {
    const { error } = await supabase.from("room_bookings").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  }

  // group bookings by day
  const days = new Map<string, Booking[]>();
  bookings.forEach((b) => {
    const key = new Date(b.starts_at).toLocaleDateString(localeFor(lang), {
      weekday: "long",
      day: "numeric",
      month: "short",
    });
    if (!days.has(key)) days.set(key, []);
    days.get(key)!.push(b);
  });

  return (
    <div className="space-y-6">
      {/* Rooms */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="font-semibold">{t("rooms_title")}</h3>
            <p className="text-xs text-muted-foreground">{t("rooms_subtitle")}</p>
          </div>
          <Dialog open={roomOpen} onOpenChange={setRoomOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Plus className="h-4 w-4" /> {t("rs_room")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("rooms_add")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>{t("common_name")}</Label>
                  <Input
                    aria-label={t("common_name")}
                    value={roomForm.name}
                    onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                    placeholder={t("rooms_name_placeholder")}
                  />
                </div>
                <div>
                  <Label>{t("type")}</Label>
                  <Select
                    value={roomForm.type}
                    onValueChange={(v) => setRoomForm({ ...roomForm, type: v })}
                  >
                    <SelectTrigger aria-label={t("type")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROOM_TYPES.map((rt) => (
                        <SelectItem key={rt.value} value={rt.value}>
                          {t(rt.label)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t("rs_capacity")}</Label>
                  <Input
                    aria-label={t("rs_capacity")}
                    type="number"
                    min={1}
                    value={roomForm.capacity}
                    onChange={(e) => setRoomForm({ ...roomForm, capacity: Number(e.target.value) })}
                  />
                </div>
                <Button onClick={createRoom} className="w-full">
                  {t("common_add")}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
            {rooms.length === 0 && (
              <p className="text-sm text-muted-foreground col-span-full">{t("rooms_empty")}</p>
            )}
            {rooms.map((r) => {
              const active = bookings.filter(
                (b) =>
                  b.room_id === r.id &&
                  new Date(b.starts_at) <= new Date() &&
                  new Date(b.ends_at) >= new Date(),
              );
              return (
                <Card key={r.id}>
                  <CardContent className="flex items-center justify-between p-3">
                    <div className="flex items-center gap-2">
                      <DoorOpen
                        className={`h-4 w-4 ${active.length ? "text-destructive" : "text-success"}`}
                      />
                      <div>
                        <p className="text-sm font-medium">{r.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {t(ROOM_TYPES.find((rt) => rt.value === r.type)?.label ?? "")} •{" "}
                          {active.length ? t("rooms_busy") : t("rooms_free")}
                        </p>
                      </div>
                    </div>
                    <Button
                      aria-label={t("delete")}
                      variant="ghost"
                      size="icon"
                      onClick={() => deleteRoom(r.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Bookings */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-semibold">{t("rooms_planning")}</h3>
          <Dialog open={bookingOpen} onOpenChange={setBookingOpen}>
            <DialogTrigger asChild>
              <Button size="sm" disabled={rooms.length === 0}>
                <CalendarPlus className="h-4 w-4" /> {t("rooms_book")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("rooms_book_title")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>{t("rs_room")}</Label>
                  <Select
                    value={bookingForm.room_id}
                    onValueChange={(v) => setBookingForm({ ...bookingForm, room_id: v })}
                  >
                    <SelectTrigger aria-label={t("rs_room")}>
                      <SelectValue placeholder={t("common_choose")} />
                    </SelectTrigger>
                    <SelectContent>
                      {rooms.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t("dash_patient")}</Label>
                  {user ? (
                    <PatientPicker
                      doctorId={user.id}
                      value={{ name: bookingForm.patient_name }}
                      onChange={(v) => setBookingForm({ ...bookingForm, patient_name: v.name })}
                    />
                  ) : (
                    <Input
                      aria-label={t("dash_patient")}
                      value={bookingForm.patient_name}
                      onChange={(e) =>
                        setBookingForm({ ...bookingForm, patient_name: e.target.value })
                      }
                    />
                  )}
                </div>
                <div>
                  <Label>{t("dash_reason")}</Label>
                  <Input
                    aria-label={t("dash_reason")}
                    value={bookingForm.purpose}
                    onChange={(e) => setBookingForm({ ...bookingForm, purpose: e.target.value })}
                    placeholder={t("rooms_reason_placeholder")}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>{t("common_start")}</Label>
                    <Input
                      aria-label={t("common_start")}
                      type="datetime-local"
                      value={bookingForm.starts_at}
                      onChange={(e) =>
                        setBookingForm({ ...bookingForm, starts_at: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label>{t("common_end")}</Label>
                    <Input
                      aria-label={t("common_end")}
                      type="datetime-local"
                      value={bookingForm.ends_at}
                      onChange={(e) => setBookingForm({ ...bookingForm, ends_at: e.target.value })}
                    />
                  </div>
                </div>
                <Button onClick={createBooking} className="w-full">
                  {t("rooms_book")}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
        <div className="space-y-3">
          {days.size === 0 && (
            <p className="text-sm text-muted-foreground">{t("rooms_none_upcoming")}</p>
          )}
          {[...days.entries()].map(([day, list]) => (
            <div key={day}>
              <p className="text-xs font-semibold uppercase text-muted-foreground mb-1">{day}</p>
              <div className="space-y-1">
                {list.map((b) => {
                  const room = rooms.find((r) => r.id === b.room_id);
                  return (
                    <div
                      key={b.id}
                      className="flex items-center justify-between rounded-lg border bg-card p-2 text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <Badge variant="outline">{room?.name || t("rs_room")}</Badge>
                        <span>
                          {new Date(b.starts_at).toLocaleTimeString(localeFor(lang), {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}{" "}
                          →{" "}
                          {new Date(b.ends_at).toLocaleTimeString(localeFor(lang), {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {b.patient_name && (
                          <span className="text-muted-foreground">• {b.patient_name}</span>
                        )}
                        {b.purpose && (
                          <span className="text-muted-foreground text-xs">— {b.purpose}</span>
                        )}
                      </div>
                      <Button
                        aria-label={t("delete")}
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteBooking(b.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
