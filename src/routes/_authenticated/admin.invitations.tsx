import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mail, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { InviteDialog } from "@/components/common/InviteDialog";

// Platform admin: invite clinic admins, labs and pharmacists (É5 / 3.7).
export const Route = createFileRoute("/_authenticated/admin/invitations")({
  component: AdminInvitationsPage,
});

function AdminInvitationsPage() {
  const { t, lang } = useI18n();
  const { isPlatformAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!loading && !isPlatformAdmin) navigate({ to: "/dashboard" });
  }, [loading, isPlatformAdmin, navigate]);

  const { data, isLoading } = useQuery({
    queryKey: ["invitations"],
    enabled: isPlatformAdmin,
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from("invitations")
        .select("id, email, role, status, created_at")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return rows ?? [];
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <Mail className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">{t("adm_tile_invitations")}</h1>
            <p className="text-sm text-muted-foreground">{t("adm_tile_invitations_desc")}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link to="/admin">{t("adm_back")}</Link>
          </Button>
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> {t("inv_title")}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("inv_history")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : !data?.length ? (
            <p className="text-sm text-muted-foreground">{t("inv_none")}</p>
          ) : (
            data.map((i) => (
              <div
                key={i.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm"
              >
                <div>
                  <p className="font-medium">{i.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(i.created_at, lang)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Badge variant="outline">{t(`inv_role_${i.role}`)}</Badge>
                  <Badge variant="secondary">
                    {i.status === "sent" ? t("inv_status_sent") : t("inv_status_existing")}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <InviteDialog
        open={open}
        onOpenChange={setOpen}
        roles={["clinic_admin", "lab_technician", "pharmacist"]}
        onInvited={() => qc.invalidateQueries({ queryKey: ["invitations"] })}
      />
    </div>
  );
}
