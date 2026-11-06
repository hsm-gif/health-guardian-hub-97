import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Smartphone } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n, fmt } from "@/lib/i18n";
import { requestPhoneCode, verifyPhoneCode } from "@/lib/phone-verification.functions";

const errorKey = async (e: unknown) =>
  e instanceof Response ? await e.text() : e instanceof Error ? e.message : String(e);

/**
 * Patient portal: records created by a doctor are linked only once the
 * patient's number is verified by SMS code (docs/PLAN-PERFECTIONNEMENT.md, P1 / S10).
 */
export function PhoneVerificationCard({
  hasPhone,
  onVerified,
}: {
  hasPhone: boolean;
  onVerified: () => void;
}) {
  const { t } = useI18n();
  const requestFn = useServerFn(requestPhoneCode);
  const verifyFn = useServerFn(verifyPhoneCode);
  const [code, setCode] = useState("");
  const [sent, setSent] = useState<{ sentTo: string; devCode: string | null } | null>(null);

  const send = useMutation({
    mutationFn: () => requestFn(),
    onSuccess: (r) => setSent(r),
    onError: async (e) => toast.error(t(await errorKey(e))),
  });
  const verify = useMutation({
    mutationFn: () => verifyFn({ data: { code } }),
    onSuccess: (r) => {
      toast.success(
        fmt(t("phone_verify_done"), {
          patients: r.linkedPatients,
          appointments: r.linkedAppointments,
        }),
      );
      onVerified();
    },
    onError: async (e) => toast.error(t(await errorKey(e))),
  });

  return (
    <Card className="border-primary/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Smartphone className="h-5 w-5 text-primary" /> {t("phone_verify_title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">{t("phone_verify_desc")}</p>
        {!hasPhone ? (
          <div className="space-y-2">
            <p className="text-sm">{t("phone_verify_missing")}</p>
            <Button asChild variant="outline" size="sm">
              <Link to="/profile">{t("phone_verify_profile")}</Link>
            </Button>
          </div>
        ) : (
          <>
            {sent && (
              <p className="text-sm">
                {fmt(t("phone_verify_sent"), { phone: sent.sentTo })}
                {sent.devCode && (
                  <span className="block text-muted-foreground">
                    {fmt(t("phone_verify_dev_code"), { code: sent.devCode })}
                  </span>
                )}
              </p>
            )}
            {sent && (
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  verify.mutate();
                }}
              >
                <div className="space-y-1">
                  <Label htmlFor="phone-code">{t("phone_verify_code_label")}</Label>
                  <Input
                    id="phone-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    className="w-36 tracking-widest"
                  />
                </div>
                <Button type="submit" disabled={code.length !== 6 || verify.isPending}>
                  {verify.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t("phone_verify_submit")}
                </Button>
              </form>
            )}
            <Button
              variant={sent ? "ghost" : "default"}
              size="sm"
              disabled={send.isPending}
              onClick={() => send.mutate()}
            >
              {send.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {sent ? t("phone_verify_resend") : t("phone_verify_send")}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
