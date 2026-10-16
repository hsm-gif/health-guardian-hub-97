import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export type MyLab = { id: string; name: string };

const STORAGE_KEY = "medilink-current-lab";

/**
 * The labs (clinics) the user works in: owned, or member at any level. The
 * catalogue, analyzers and printers of the laboratory pages belong to one of
 * them; the choice is remembered on this device.
 */
export function useMyLabs() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["my-labs", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<MyLab[]> => {
      if (!user) return [];
      const [{ data: owned }, { data: memberships }] = await Promise.all([
        supabase.from("clinics").select("id,name").eq("owner_id", user.id),
        supabase.from("clinic_members").select("clinic_id").eq("user_id", user.id),
      ]);
      const ids = (memberships ?? [])
        .map((m) => m.clinic_id)
        .filter((id) => !(owned ?? []).some((c) => c.id === id));
      const { data: others } = ids.length
        ? await supabase.from("clinics").select("id,name").in("id", ids)
        : { data: [] };
      return [...(owned ?? []), ...(others ?? [])].sort((a, b) => a.name.localeCompare(b.name));
    },
  });

  const [picked, setPicked] = useState<string | null>(() => {
    try {
      return typeof window === "undefined" ? null : window.localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (!picked) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, picked);
    } catch {
      // Private window or blocked storage: the choice is simply not remembered.
    }
  }, [picked]);

  const labs = query.data ?? [];
  const current = labs.find((l) => l.id === picked) ?? labs[0] ?? null;
  return { labs, current, setCurrent: setPicked, isLoading: query.isLoading };
}
