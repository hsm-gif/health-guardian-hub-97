import {
  createFileRoute,
  Outlet,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { IdleLogoutGuard } from "@/components/IdleLogoutGuard";
import { TrialBanner } from "@/components/TrialBanner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated")({
  component: AuthLayout,
});

const PATIENT_ALLOWED = [
  "/patient",
  "/social",
  "/profile",
  "/notifications",
  "/change-password",
  "/teleconsultation",
  "/teleconsultations",
];

const LAB_TECH_ALLOWED = [
  "/lab",
  "/suppliers",
  "/social",
  "/profile",
  "/notifications",
  "/change-password",
];

const SUPPLIER_ALLOWED = [
  "/shop",
  "/my-orders",
  "/suppliers/orders",
  "/social",
  "/profile",
  "/notifications",
  "/change-password",
];

const DOCTOR_UNVERIFIED_ALLOWED = [
  "/verification",
  "/profile",
  "/messages",
  "/notifications",
  "/change-password",
];



const DOCTOR_OR_CLINIC_ADMIN_PREFIXES = [
  "/dashboard",
  "/patients",
  "/appointments",
  "/settings",
  "/clinic/queue",
];

const CLINIC_ADMIN_ONLY_PREFIXES = [
  "/clinic/manage",
  "/clinic/inventory",
  "/clinic/analytics",
  "/clinic/backup",
];

const PLATFORM_ADMIN_ONLY_PREFIXES = ["/admin"];

function AuthLayout() {
  const {
    user,
    loading,
    roles,
    primaryRole,
    mustChangePassword,
    isPlatformAdmin,
    isClinicAdmin,
    isDoctor,
    isLab,
    isSupplier,
  } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [verificationStatus, setVerificationStatus] = useState<string | null>(null);
  const [accountStatus, setAccountStatus] = useState<string | null>(null);
  const [mfaState, setMfaState] = useState<"loading" | "ok" | "needs_challenge" | "needs_enrollment">("loading");

  const isPro = isDoctor || isClinicAdmin || isLab || isSupplier || isPlatformAdmin;

  useEffect(() => {
    if (!user) {
      setVerificationStatus(null);
      setAccountStatus(null);
      return;
    }
    supabase
      .from("profiles")
      .select("verification_status, account_status")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        setVerificationStatus(data?.verification_status ?? "unverified");
        setAccountStatus((data as { account_status?: string } | null)?.account_status ?? "active");
      });
  }, [user]);

  useEffect(() => {
    if (!user) return;
    if (!isPro) {
      setMfaState("ok");
      return;
    }
    (async () => {
      const [{ data: aal }, { data: factors }] = await Promise.all([
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.auth.mfa.listFactors(),
      ]);
      const hasVerified = (factors?.totp ?? []).some((f) => f.status === "verified");
      if (!hasVerified) setMfaState("needs_enrollment");
      else if (aal?.currentLevel !== "aal2") setMfaState("needs_challenge");
      else setMfaState("ok");
    })();
  }, [user, isPro]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate({ to: "/login" });
      return;
    }

    // Compte gelé (essai expiré) — bloquer toutes les pages sauf la page de gel
    if (
      isPro &&
      accountStatus === "frozen" &&
      pathname !== "/account/frozen" &&
      pathname !== "/contact"
    ) {
      navigate({ to: "/account/frozen" });
      return;
    }

    // Force password change for any user flagged
    if (mustChangePassword && pathname !== "/change-password") {
      navigate({ to: "/change-password" });
      return;
    }

    // MFA obligatoire pour les pros
    if (isPro && mfaState === "needs_challenge" && pathname !== "/mfa-challenge") {
      navigate({ to: "/mfa-challenge" });
      return;
    }
    if (
      isPro &&
      mfaState === "needs_enrollment" &&
      pathname !== "/security" &&
      pathname !== "/change-password"
    ) {
      navigate({ to: "/security" });
      return;
    }

    // Doctor not yet verified: restrict to verification + basic pages
    if (
      isDoctor &&
      !isPlatformAdmin &&
      verificationStatus !== null &&
      verificationStatus !== "verified"
    ) {
      const allowed = DOCTOR_UNVERIFIED_ALLOWED.some((p) => pathname.startsWith(p));
      if (!allowed) {
        navigate({ to: "/verification" });
        return;
      }
    }


    // Patients can only access patient pages
    if (primaryRole === "patient") {
      const allowed = PATIENT_ALLOWED.some((p) => pathname.startsWith(p));
      if (!allowed) {
        navigate({ to: "/patient" });
      }
      return;
    }

    // Lab technicians: restricted to /lab/* unless they also have doctor/clinic_admin
    if (isLab && !isClinicAdmin && !isDoctor) {
      const allowed = LAB_TECH_ALLOWED.some((p) => pathname.startsWith(p));
      if (!allowed) {
        navigate({ to: "/lab" });
      }
      return;
    }

    // Suppliers: restricted to /shop/*, /my-orders, profile
    if (isSupplier && !isClinicAdmin && !isDoctor && !isLab) {
      const allowed = SUPPLIER_ALLOWED.some((p) => pathname.startsWith(p));
      if (!allowed) {
        navigate({ to: "/shop" });
      }
      return;
    }

    // Doctors / admin should not land on /patient
    if (pathname.startsWith("/patient") && !pathname.startsWith("/patients")) {
      navigate({ to: "/dashboard" });
      return;
    }

    // Platform admin-only routes (/admin/*) — except /admin/blog which doctors can also access
    if (
      PLATFORM_ADMIN_ONLY_PREFIXES.some((p) => pathname.startsWith(p)) &&
      !pathname.startsWith("/admin/blog") &&
      !isPlatformAdmin
    ) {
      navigate({ to: "/dashboard" });
      return;
    }

    // /admin/blog is accessible to platform admins and doctors
    if (pathname.startsWith("/admin/blog") && !isPlatformAdmin && !isDoctor) {
      navigate({ to: "/dashboard" });
      return;
    }


    // Clinic admin-only routes (/clinic/manage|inventory|analytics)
    if (
      CLINIC_ADMIN_ONLY_PREFIXES.some((p) => pathname.startsWith(p)) &&
      !isClinicAdmin
    ) {
      navigate({ to: "/dashboard" });
      return;
    }

    // Doctor-or-clinic-admin routes
    if (
      DOCTOR_OR_CLINIC_ADMIN_PREFIXES.some((p) => pathname.startsWith(p)) &&
      !isDoctor &&
      !isClinicAdmin &&
      !isPlatformAdmin
    ) {
      navigate({ to: "/" });
    }
  }, [
    user,
    loading,
    roles,
    primaryRole,
    mustChangePassword,
    isPlatformAdmin,
    isClinicAdmin,
    isDoctor,
    isLab,
    isSupplier,
    pathname,
    navigate,
    verificationStatus,
    accountStatus,
    mfaState,
    isPro,
  ]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        {t("loading")}
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <AppHeader />
      <TrialBanner />
      <IdleLogoutGuard />
      <main className="container mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
