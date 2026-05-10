import { useQuery } from "@tanstack/react-query";
import { Printer, X } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { calcAge, formatDate } from "@/lib/format";

type Patient = {
  id: string;
  full_name: string;
  date_of_birth?: string | null;
  gender?: string | null;
};

type Prescription = {
  id: string;
  medication: string;
  dosage?: string | null;
  frequency?: string | null;
  duration?: string | null;
  notes?: string | null;
};

export function PrescriptionPrintDialog({
  open,
  onOpenChange,
  prescriptions,
  patient,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  prescriptions: Prescription[];
  patient: Patient;
}) {
  const { t, lang, dir } = useI18n();
  const { user } = useAuth();

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();
      return data;
    },
    enabled: !!user && open,
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[95vh] overflow-hidden p-0 flex flex-col gap-0">
        {/* Action bar — hidden when printing */}
        <div className="no-print flex items-center justify-between border-b bg-background p-3 shrink-0">
          <h2 className="font-semibold">{t("print_prescription")}</h2>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              <X className="h-4 w-4" /> {t("cancel")}
            </Button>
            <Button size="sm" onClick={handlePrint}>
              <Printer className="h-4 w-4" /> {t("print")}
            </Button>
          </div>
        </div>

        {/* Preview wrapper — gray backdrop + scrollable, mimicking real paper */}
        <div className="no-print flex-1 overflow-auto bg-muted/40 p-6 flex justify-center">
          <div
            className="print-area bg-white text-black shadow-2xl"
            dir={dir}
            style={{
              width: "148mm",
              minHeight: "210mm",
              padding: "12mm",
              fontFamily: lang === "ar" ? "'Cairo', sans-serif" : "'Inter', sans-serif",
            }}
          >
          {/* Custom header */}
          {profile?.prescription_header && (
            <div className="text-center text-xs whitespace-pre-line text-gray-700 mb-2">
              {profile.prescription_header}
            </div>
          )}
          {/* Header */}
          <div className="border-b-2 border-gray-800 pb-3 mb-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold">
                  {profile?.full_name || user?.user_metadata?.full_name || t("doctor")}
                </h1>
                {profile?.specialty && (
                  <p className="text-sm">{profile.specialty}</p>
                )}
              </div>
              <div className="text-end text-sm">
                {profile?.clinic_name && (
                  <p className="font-semibold">{profile.clinic_name}</p>
                )}
                {profile?.clinic_address && <p>{profile.clinic_address}</p>}
                {profile?.phone && <p>{profile.phone}</p>}
              </div>
            </div>
          </div>

          {/* Title */}
          <h2 className="text-center text-2xl font-bold mb-5 underline">
            {t("prescription")}
          </h2>

          {/* Patient & date */}
          <div className="grid grid-cols-2 gap-3 mb-5 text-sm">
            <div>
              <span className="font-semibold">{t("patient_name")}:</span>{" "}
              {patient.full_name}
            </div>
            <div className="text-end">
              <span className="font-semibold">{t("date")}:</span>{" "}
              {formatDate(new Date(), lang)}
            </div>
            {patient.date_of_birth && (
              <div>
                <span className="font-semibold">{t("age")}:</span>{" "}
                {calcAge(patient.date_of_birth)}
              </div>
            )}
            {patient.gender && (
              <div>
                <span className="font-semibold">{t("gender")}:</span>{" "}
                {t(patient.gender as "male" | "female")}
              </div>
            )}
          </div>

          {/* Medications table */}
          <table className="w-full border-collapse text-sm mb-6">
            <thead>
              <tr>
                <th className="border border-gray-700 bg-gray-100 p-2 text-start">
                  {t("medication")}
                </th>
                <th className="border border-gray-700 bg-gray-100 p-2 text-start">
                  {t("dosage")}
                </th>
                <th className="border border-gray-700 bg-gray-100 p-2 text-start">
                  {t("frequency")}
                </th>
                <th className="border border-gray-700 bg-gray-100 p-2 text-start">
                  {t("duration")}
                </th>
              </tr>
            </thead>
            <tbody>
              {prescriptions.map((p) => (
                <tr key={p.id}>
                  <td className="border border-gray-700 p-2 font-medium">
                    {p.medication}
                  </td>
                  <td className="border border-gray-700 p-2">{p.dosage || "—"}</td>
                  <td className="border border-gray-700 p-2">{p.frequency || "—"}</td>
                  <td className="border border-gray-700 p-2">{p.duration || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Notes */}
          {prescriptions.some((p) => p.notes) && (
            <div className="mb-6 text-sm">
              <p className="font-semibold mb-1">{t("notes")}:</p>
              <ul className="list-disc list-inside space-y-1">
                {prescriptions
                  .filter((p) => p.notes)
                  .map((p) => (
                    <li key={p.id}>
                      <span className="font-medium">{p.medication}:</span> {p.notes}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {/* Signature */}
          <div className="mt-12 flex justify-end">
            <div className="text-center">
              <div className="border-t border-gray-700 pt-2 px-12">
                <p className="text-sm">{t("signature")}</p>
              </div>
            </div>
          </div>

          {/* Custom footer */}
          {profile?.prescription_footer && (
            <div className="border-t mt-6 pt-3 text-center text-xs whitespace-pre-line text-gray-700">
              {profile.prescription_footer}
            </div>
          )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
