// Letterheads of printed documents (migration 20261016120000): which
// organisations the user designs for, and which letterhead a document uses.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { letterheadFromRow, type Letterhead, type LetterheadKind } from "@/lib/letterhead";

export type AdminClinic = {
  id: string;
  name: string;
  logo_url: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
};

const CLINIC_COLUMNS = "id, name, logo_url, address, city, phone, email, website";

/** Clinics (or laboratories) the user owns or administers. */
export function useAdminClinics() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["admin-clinics", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<AdminClinic[]> => {
      if (!user) return [];
      const [{ data: owned }, { data: memberships }] = await Promise.all([
        supabase.from("clinics").select(CLINIC_COLUMNS).eq("owner_id", user.id),
        supabase
          .from("clinic_members")
          .select("clinic_id")
          .eq("user_id", user.id)
          .in("role", ["admin", "super_admin"]),
      ]);
      const ids = (memberships ?? [])
        .map((m) => m.clinic_id)
        .filter((id) => !(owned ?? []).some((c) => c.id === id));
      const { data: administered } = ids.length
        ? await supabase.from("clinics").select(CLINIC_COLUMNS).in("id", ids)
        : { data: [] };
      return [...(owned ?? []), ...(administered ?? [])] as AdminClinic[];
    },
  });
}

/** Details of a clinic, used to prefill its letterhead. */
export function clinicDefaults(c: AdminClinic): Letterhead {
  return {
    org_name: c.name,
    logo_url: c.logo_url,
    address: [c.address, c.city].filter(Boolean).join(", ") || null,
    phone: c.phone,
    email: c.email,
    website: c.website,
  };
}

async function letterheadOf(kind: LetterheadKind, clinicIds: string[]): Promise<Letterhead | null> {
  if (!clinicIds.length) return null;
  const { data } = await supabase
    .from("document_letterheads")
    .select("*")
    .eq("kind", kind)
    .in("clinic_id", clinicIds)
    .limit(1);
  return letterheadFromRow(data?.[0]);
}

/** Letterhead of the laboratory the user works in (lab invoices). */
export function useMyLabLetterhead() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["letterhead-for", "my-lab", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return null;
      const [{ data: owned }, { data: memberships }] = await Promise.all([
        supabase.from("clinics").select("id").eq("owner_id", user.id),
        supabase.from("clinic_members").select("clinic_id").eq("user_id", user.id),
      ]);
      const ids = [
        ...new Set([
          ...(memberships ?? []).map((m) => m.clinic_id),
          ...(owned ?? []).map((c) => c.id),
        ]),
      ];
      return letterheadOf("lab", ids);
    },
  });
}

/** Letterhead of the laboratory of a sample (patient's sample report). */
export function fetchLabLetterhead(clinicId: string | null | undefined) {
  return letterheadOf("lab", clinicId ? [clinicId] : []);
}

/** Prescription letterhead of the clinic a doctor practises in, if designed. */
export async function fetchDoctorLetterhead(doctorId: string): Promise<Letterhead | null> {
  const { data } = await supabase.rpc("doctor_letterhead", { _doctor_id: doctorId });
  return letterheadFromRow(Array.isArray(data) ? data[0] : data);
}

/** Letterhead of the pharmacist's pharmacy. */
export function usePharmacyLetterhead() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["letterhead-for", "pharmacy", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase
        .from("document_letterheads")
        .select("*")
        .eq("kind", "pharmacy")
        .eq("user_id", user.id)
        .maybeSingle();
      return letterheadFromRow(data);
    },
  });
}
