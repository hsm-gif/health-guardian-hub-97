import { createFileRoute, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { HelpProvider } from "@/components/help/HelpProvider";
import { IdleLogoutGuard } from "@/components/IdleLogoutGuard";
import { LoadingState } from "@/components/common/PageStates";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { isProRole, resolveRedirect, type AccessState } from "@/lib/navigation";
import { readAccessSnapshot, saveAccessSnapshot } from "@/lib/offline-access";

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
      .then(({ data, error }) => {
        if (error) {
          // Offline: last answer from the server, or the most restrictive default.
          const snap = readAccessSnapshot(user.id);
          setVerificationStatus(snap?.verificationStatus ?? "unverified");
          setAccountStatus(snap?.accountStatus ?? "active");
          return;
        }
        const verification = data?.verification_status ?? "unverified";
        const account = (data as { account_status?: string } | null)?.account_status ?? "active";
        setVerificationStatus(verification);
        setAccountStatus(account);
        saveAccessSnapshot(user.id, { verificationStatus: verification, accountStatus: account });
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
        // aal2 is read from the session token and already proves a verified
        // second factor, so it needs no network (works offline).
        const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aal?.currentLevel === "aal2") {
          setMfaState("ok");
          return;
        }
        const { data: factors } = await supabase.auth.mfa.listFactors();
        const hasVerified = (factors?.totp ?? []).some((f) => f.status === "verified");
        if (!hasVerified) setMfaState("needs_enrollment");
        else setMfaState("needs_challenge");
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
