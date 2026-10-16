import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  clearAccessSnapshot,
  isOffline,
  readAccessSnapshot,
  readStoredSession,
  saveAccessSnapshot,
} from "@/lib/offline-access";
import { wipeOfflineData } from "@/lib/offline-vault";

export type AppRole =
  | "platform_admin"
  | "clinic_admin"
  | "moderator"
  | "doctor"
  | "assistant"
  | "user"
  | "patient"
  | "lab_technician"
  | "lab_biologist"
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

// Offline with an expired token Supabase reports no session but keeps it
// stored (and refreshes it once back online): keep the user signed in.
function withOfflineFallback(s: Session | null): Session | null {
  return s ?? (isOffline() ? readStoredSession<Session>() : null);
}

function pickPrimary(roles: AppRole[]): AppRole | null {
  if (roles.includes("platform_admin")) return "platform_admin";
  if (roles.includes("clinic_admin")) return "clinic_admin";
  if (roles.includes("doctor")) return "doctor";
  if (roles.includes("lab_technician")) return "lab_technician";
  if (roles.includes("lab_biologist")) return "lab_biologist";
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
  const queryClient = useQueryClient();

  const loadRoles = async (uid: string | undefined) => {
    if (!uid) {
      setRoles([]);
      setMustChangePassword(false);
      return;
    }
    const [rolesRes, profileRes] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", uid),
      supabase.from("profiles").select("must_change_password").eq("id", uid).maybeSingle(),
    ]);
    if (rolesRes.error || profileRes.error) {
      // Offline: fall back to what the server last said for this user.
      const snap = readAccessSnapshot(uid);
      setRoles((snap?.roles ?? []) as AppRole[]);
      setMustChangePassword(snap?.mustChangePassword ?? false);
      return;
    }
    const nextRoles = ((rolesRes.data ?? []) as { role: AppRole }[]).map((r) => r.role);
    const mustChange = !!profileRes.data?.must_change_password;
    setRoles(nextRoles);
    setMustChangePassword(mustChange);
    saveAccessSnapshot(uid, { roles: nextRoles, mustChangePassword: mustChange });
  };

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT") {
        // Nothing from the session may stay readable on the device.
        queryClient.clear();
        clearAccessSnapshot();
        void wipeOfflineData();
      }
      const current = event === "SIGNED_OUT" ? null : withOfflineFallback(s);
      setSession(current);
      setUser(current?.user ?? null);
      // Defer to avoid recursive supabase calls inside callback
      setTimeout(() => {
        loadRoles(current?.user?.id);
      }, 0);
    });

    supabase.auth.getSession().then(async ({ data }) => {
      const current = withOfflineFallback(data.session);
      setSession(current);
      setUser(current?.user ?? null);
      await loadRoles(current?.user?.id);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, [queryClient]);

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } finally {
      // Also when offline, where the SIGNED_OUT event may not reach us.
      queryClient.clear();
      clearAccessSnapshot();
      await wipeOfflineData();
    }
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
        isLab: roles.includes("lab_technician") || roles.includes("lab_biologist"),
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
