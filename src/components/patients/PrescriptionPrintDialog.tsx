import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";
import { Loader2, Printer, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { prescriptionHtml } from "@/lib/branded-documents";
import { printDocument } from "@/lib/print-document";
import { fetchDoctorLetterhead } from "@/hooks/use-letterhead";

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

/**
 * Prints a prescription with the letterhead of the doctor's clinic, designed
 * by its administrator (/clinic/documents), else with the doctor's own
 * settings (/settings/prescription). The preview is the printed document.
 */
export function PrescriptionPrintDialog({
  open,
  onOpenChange,
  prescriptions,
  patient,
  doctorId,
  qrToken,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  prescriptions: Prescription[];
  patient: Patient;
  /** Prescribing doctor when someone else prints (receptionist, nurse). */
  doctorId?: string;
  /** Code of a signed line: printed as the QR the pharmacist scans. */
  qrToken?: string | null;
}) {
  const { t, lang } = useI18n();
  const { user } = useAuth();

  // The header is always the prescribing doctor's, whoever prints it.
  const printFor = doctorId ?? user?.id;
  const { data: profile, isLoading: loadingProfile } = useQuery({
    queryKey: ["prescription-print-header", printFor],
    queryFn: async () => {
      if (!printFor) return null;
      const { data } = await supabase.rpc("prescription_print_header", { _doctor_id: printFor });
      return (Array.isArray(data) ? data[0] : data) ?? null;
    },
    enabled: !!printFor && open,
  });
  const { data: clinic, isLoading: loadingClinic } = useQuery({
    queryKey: ["letterhead-for", "doctor", printFor],
    queryFn: () => (printFor ? fetchDoctorLetterhead(printFor) : null),
    enabled: !!printFor && open,
  });
  const { data: qrDataUrl } = useQuery({
    queryKey: ["prescription-qr", qrToken],
    enabled: !!qrToken && open,
    queryFn: () =>
      QRCode.toDataURL(`${window.location.origin}/verify-prescription/${qrToken}`, {
        width: 220,
        margin: 1,
      }),
  });

  const html = useMemo(
    () =>
      prescriptionHtml(
        {
          clinic,
          doctor: profile ?? { full_name: user?.user_metadata?.full_name ?? null },
          patient,
          lines: prescriptions,
          qrDataUrl,
          date: new Date(),
        },
        t,
        lang,
      ),
    [clinic, profile, user, patient, prescriptions, qrDataUrl, t, lang],
  );
  const loading = loadingProfile || loadingClinic;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[95vh] overflow-hidden p-0 flex flex-col gap-0">
        <div className="flex items-center justify-between border-b bg-background p-3 shrink-0">
          <DialogTitle className="font-semibold">{t("print_prescription")}</DialogTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              <X className="h-4 w-4" /> {t("cancel")}
            </Button>
            <Button size="sm" onClick={() => printDocument(html)} disabled={loading}>
              <Printer className="h-4 w-4" /> {t("print")}
            </Button>
          </div>
        </div>
        <div className="flex-1 overflow-auto bg-muted/40 p-6 flex justify-center">
          {loading ? (
            <Loader2 className="mt-10 h-6 w-6 animate-spin text-muted-foreground" />
          ) : (
            <iframe
              title={t("print_prescription")}
              srcDoc={html}
              sandbox=""
              className="bg-white shadow-2xl"
              style={{ width: "148mm", height: "210mm" }}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
