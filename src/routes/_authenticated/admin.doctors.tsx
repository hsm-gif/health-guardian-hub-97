import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus, KeyRound, Copy, Stethoscope } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import {
  createDoctor,
  listDoctors,
  resetDoctorPassword,
} from "@/lib/admin-doctors.functions";
import { LoadingState } from "@/components/common/PageStates";

export const Route = createFileRoute("/_authenticated/admin/doctors")({
  component: AdminDoctorsPage,
});

function genPassword() {
  const alphabet =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let s = "";
  const a = new Uint32Array(12);
  crypto.getRandomValues(a);
  for (let i = 0; i < 12; i++) s += alphabet[a[i] % alphabet.length];
  return s;
}

function AdminDoctorsPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const list = useServerFn(listDoctors);
  const create = useServerFn(createDoctor);
  const reset = useServerFn(resetDoctorPassword);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-doctors"],
    queryFn: () => list(),
  });

  const [open, setOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [credResult, setCredResult] = useState<{
    email: string;
    password: string;
  } | null>(null);

  const [form, setForm] = useState({
    email: "",
    fullName: "",
    specialty: "",
    phone: "",
    tempPassword: genPassword(),
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await create({ data: form });
      setCredResult({ email: form.email, password: form.tempPassword });
      setOpen(false);
      setResultOpen(true);
      setForm({
        email: "",
        fullName: "",
        specialty: "",
        phone: "",
        tempPassword: genPassword(),
      });
      qc.invalidateQueries({ queryKey: ["admin-doctors"] });
    } catch (err) {
      const msg = err instanceof Response ? await err.text() : String(err);
      toast.error(msg || t("error"));
    }
  };

  const handleReset = async (doctorId: string, doctorEmail: string) => {
    const newPassword = genPassword();
    try {
      await reset({ data: { doctorId, newPassword } });
      setCredResult({ email: doctorEmail, password: newPassword });
      setResultOpen(true);
      qc.invalidateQueries({ queryKey: ["admin-doctors"] });
    } catch (err) {
      const msg = err instanceof Response ? await err.text() : String(err);
      toast.error(msg || t("error"));
    }
  };

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success(t("copied"));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("manage_doctors")}</h1>
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> {t("add_doctor")}
        </Button>
      </div>

      {isLoading ? (
        <LoadingState rows={3} />
      ) : data?.doctors.length === 0 ? (
        <Card className="p-6 text-center text-muted-foreground">
          {t("no_doctors")}
        </Card>
      ) : (
        <div className="grid gap-3">
          {data?.doctors.map((d: any) => (
            <Card key={d.id} className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-primary-soft p-2 text-primary">
                  <Stethoscope className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold">{d.full_name || "—"}</p>
                  <p className="text-sm text-muted-foreground">
                    {d.specialty || ""}
                    {d.phone ? ` · ${d.phone}` : ""}
                  </p>
                  {d.must_change_password && (
                    <p className="text-xs text-warning-ink">
                      {t("must_change_password")}
                    </p>
                  )}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleReset(d.id, "")}
              >
                <KeyRound className="h-4 w-4" /> {t("reset_password")}
              </Button>
            </Card>
          ))}
        </div>
      )}

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("add_doctor")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label>{t("full_name")}</Label>
              <Input
                required
                value={form.fullName}
                onChange={(e) =>
                  setForm({ ...form, fullName: e.target.value })
                }
              />
            </div>
            <div>
              <Label>{t("email")}</Label>
              <Input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("specialty")}</Label>
              <Input
                value={form.specialty}
                onChange={(e) =>
                  setForm({ ...form, specialty: e.target.value })
                }
              />
            </div>
            <div>
              <Label>{t("phone")}</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("temp_password")}</Label>
              <div className="flex gap-2">
                <Input
                  required
                  value={form.tempPassword}
                  onChange={(e) =>
                    setForm({ ...form, tempPassword: e.target.value })
                  }
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setForm({ ...form, tempPassword: genPassword() })
                  }
                >
                  {t("generate_temp_password")}
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit">{t("save")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Credentials result dialog */}
      <Dialog open={resultOpen} onOpenChange={setResultOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("doctor_created")}</DialogTitle>
            <DialogDescription>
              {t("give_credentials_to_doctor")}
            </DialogDescription>
          </DialogHeader>
          {credResult && (
            <div className="space-y-3">
              {credResult.email && (
                <div>
                  <Label>{t("email")}</Label>
                  <div className="flex gap-2">
                    <Input readOnly value={credResult.email} />
                    <Button
                      variant="outline"
                      onClick={() => copy(credResult.email)}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
              <div>
                <Label>{t("temp_password")}</Label>
                <div className="flex gap-2">
                  <Input readOnly value={credResult.password} />
                  <Button
                    variant="outline"
                    onClick={() => copy(credResult.password)}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setResultOpen(false)}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
