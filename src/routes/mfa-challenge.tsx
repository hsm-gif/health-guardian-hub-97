import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { getRoleHome } from "@/lib/navigation";

export const Route = createFileRoute("/mfa-challenge")({
  component: MfaChallengePage,
});

function MfaChallengePage() {
  const navigate = useNavigate();
  const { roles } = useAuth();
  const [loading, setLoading] = useState(true);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) {
        navigate({ to: "/login" });
        return;
      }
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) {
        toast.error(error.message);
        setLoading(false);
        return;
      }
      const totp = (data?.totp ?? []).find((f) => f.status === "verified");
      if (!totp) {
        navigate({ to: "/security" });
        return;
      }
      setFactorId(totp.id);
      const ch = await supabase.auth.mfa.challenge({ factorId: totp.id });
      if (ch.error) toast.error(ch.error.message);
      else setChallengeId(ch.data.id);
      setLoading(false);
    })();
  }, [navigate]);

  const verify = async () => {
    if (!factorId || !challengeId || code.length !== 6) return;
    setVerifying(true);
    const { error } = await supabase.auth.mfa.verify({
      factorId,
      challengeId,
      code: code.trim(),
    });
    setVerifying(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await supabase.rpc("log_audit_event" as any, {
      _action: "MFA_CHALLENGE_PASSED",
      _target_table: "auth.mfa_factors",
      _target_id: factorId,
    });
    toast.success("Vérification réussie");
    navigate({ to: getRoleHome(roles) });
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-muted/30">
      <Card className="max-w-md w-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary" />
            Vérification en deux étapes
          </CardTitle>
          <CardDescription>
            Saisissez le code à 6 chiffres affiché par votre application d'authentification.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Préparation…
            </div>
          ) : (
            <>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                className="font-mono tracking-widest text-center text-2xl"
              />
              <Button
                onClick={verify}
                disabled={code.length !== 6 || verifying}
                className="w-full"
              >
                {verifying && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Vérifier
              </Button>
              <Button
                variant="ghost"
                className="w-full"
                onClick={async () => {
                  await supabase.auth.signOut();
                  navigate({ to: "/login" });
                }}
              >
                Se déconnecter
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
