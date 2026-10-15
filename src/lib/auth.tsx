import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole =
  | "platform_admin"
  | "clinic_admin"
  | "moderator"
  | "doctor"
  | "assistant"
  | "user"
  | "patient"
  | "lab_technician"
  | "supplier"
  | "nurse"
  | "pharmacist";

type AuthCtx = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  roles: AppRole[];
  primaryRole: AppRole | null;
  mustChangePassword: boolean;
  // Convenience role helpers — prefer these over roles.includes(...)
  isPlatformAdmin: boolean;
  isClinicAdmin: boolean;
  isDoctor: boolean;
  isLab: boolean;
  isSupplier: boolean;
  isAssistant: boolean;
  isPatient: boolean;
  refreshRoles: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthCtx | null>(null);

function pickPrimary(roles: AppRole[]): AppRole | null {
  if (roles.includes("platform_admin")) return "platform_admin";
  if (roles.includes("clinic_admin")) return "clinic_admin";
  if (roles.includes("doctor")) return "doctor";
  if (roles.includes("lab_technician")) return "lab_technician";
  if (roles.includes("supplier")) return "supplier";
  if (roles.includes("pharmacist")) return "pharmacist";
  if (roles.includes("nurse")) return "nurse";
  if (roles.includes("assistant")) return "assistant";
  if (roles.includes("patient")) return "patient";
  return roles[0] ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [mustChangePassword, setMustChangePassword] = useState(false);

  const loadRoles = async (uid: string | undefined) => {
    if (!uid) {
      setRoles([]);
      setMustChangePassword(false);
      return;
    }
    const [{ data: rolesData }, { data: profile }] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", uid),
      supabase.from("profiles").select("must_change_password").eq("id", uid).maybeSingle(),
    ]);
    setRoles(((rolesData ?? []) as { role: AppRole }[]).map((r) => r.role));
    setMustChangePassword(!!profile?.must_change_password);
  };

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      // Defer to avoid recursive supabase calls inside callback
      setTimeout(() => {
        loadRoles(s?.user?.id);
      }, 0);
    });

    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      await loadRoles(data.session?.user?.id);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const refreshRoles = async () => {
    await loadRoles(user?.id);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        roles,
        primaryRole: pickPrimary(roles),
        mustChangePassword,
        isPlatformAdmin: roles.includes("platform_admin"),
        isClinicAdmin: roles.includes("clinic_admin"),
        isDoctor: roles.includes("doctor"),
        isLab: roles.includes("lab_technician"),
        isSupplier: roles.includes("supplier"),
        isAssistant: roles.includes("assistant"),
        isPatient: roles.includes("patient"),
        refreshRoles,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
