import {
  createFileRoute,
  Outlet,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { AppHeader } from "@/components/AppHeader";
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

const SUPPLIER_ALLOWED = [
  "/shop",
  "/my-orders",
  "/social",
  "/profile",
  "/notifications",
  "/change-password",
];

const DOCTOR_ONLY_PREFIXES = [
  "/dashboard",
  "/patients",
  "/appointments",
  "/settings",
];

const ADMIN_ONLY_PREFIXES = ["/admin"];

function AuthLayout() {
  const { user, loading, roles, primaryRole, mustChangePassword } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate({ to: "/login" });
      return;
    }

    // Force password change for any user flagged
    if (mustChangePassword && pathname !== "/change-password") {
      navigate({ to: "/change-password" });
      return;
    }

    // Patients can only access patient pages
    if (primaryRole === "patient") {
      const allowed = PATIENT_ALLOWED.some((p) => pathname.startsWith(p));
      if (!allowed) {
        navigate({ to: "/patient" });
      }
      return;
    }

    // Lab technicians: restricted to /lab/*
    if (primaryRole === "lab_technician" && !roles.includes("clinic_admin") && !roles.includes("doctor")) {
      const allowed = LAB_TECH_ALLOWED.some((p) => pathname.startsWith(p));
      if (!allowed) {
        navigate({ to: "/lab" });
      }
      return;
    }

    // Suppliers: restricted to /shop/*, /my-orders, profile
    if (
      roles.includes("supplier") &&
      !roles.includes("clinic_admin") &&
      !roles.includes("doctor") &&
      !roles.includes("lab_technician")
    ) {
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

    // Admin-only routes
    if (
      ADMIN_ONLY_PREFIXES.some((p) => pathname.startsWith(p)) &&
      !roles.includes("clinic_admin")
    ) {
      navigate({ to: "/dashboard" });
      return;
    }

    // Doctor-only routes (allow if doctor or clinic_admin)
    if (
      DOCTOR_ONLY_PREFIXES.some((p) => pathname.startsWith(p)) &&
      !roles.includes("doctor") &&
      !roles.includes("clinic_admin")
    ) {
      navigate({ to: "/" });
    }
  }, [
    user,
    loading,
    roles,
    primaryRole,
    mustChangePassword,
    pathname,
    navigate,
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
      <main className="container mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
