import {
  createFileRoute,
  Outlet,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { HelpProvider } from "@/components/help/HelpProvider";
import { IdleLogoutGuard } from "@/components/IdleLogoutGuard";
import { LoadingState } from "@/components/common/PageStates";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { isProRole, resolveRedirect, type AccessState } from "@/lib/navigation";

export const Route = createFileRoute("/_authenticated")({
  component: AuthLayout,
});

function AuthLayout() {
  const { user, loading, roles, primaryRole, mustChangePassword, isDoctor } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [verificationStatus, setVerificationStatus] = useState<string | null>(null);
  const [accountStatus, setAccountStatus] = useState<string | null>(null);
  const [mfaState, setMfaState] = useState<AccessState["mfaState"]>("loading");

  const isPro = isProRole(roles);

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
      try {
        const [{ data: aal }, { data: factors }] = await Promise.all([
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
          supabase.auth.mfa.listFactors(),
        ]);
        const hasVerified = (factors?.totp ?? []).some((f) => f.status === "verified");
        if (!hasVerified) setMfaState("needs_enrollment");
        else if (aal?.currentLevel !== "aal2") setMfaState("needs_challenge");
        else setMfaState("ok");
      } catch {
        // Fail closed: ask for the second factor rather than letting the user through.
        setMfaState("needs_challenge");
      }
    })();
  }, [user, isPro]);

  // Wait for every input of the access decision so forbidden pages never flash.
  const pending =
    loading ||
    !user ||
    mfaState === "loading" ||
    (isPro && accountStatus === null) ||
    (isDoctor && verificationStatus === null);

  const target = pending
    ? null
    : resolveRedirect(pathname, roles, {
        primaryRole,
        mustChangePassword,
        verificationStatus,
        accountStatus,
        mfaState,
      });

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate({ to: "/login" });
      return;
    }
    if (target) navigate({ to: target });
  }, [loading, user, target, navigate]);

  if (pending || target) {
    return <LoadingState fullScreen />;
  }

  return (
    <HelpProvider>
      <AppShell>
        <IdleLogoutGuard />
        <Outlet />
      </AppShell>
    </HelpProvider>
  );
}
