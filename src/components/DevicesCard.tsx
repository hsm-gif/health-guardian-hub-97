import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Laptop, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

type Device = {
  id: string;
  name: string;
  platform: string | null;
  app_version: string | null;
  created_at: string;
  last_seen_at: string;
  revoked_at: string | null;
};

/**
 * Computers where the MediLink Desktop app was activated (offline mode).
 * Revoking one wipes its local encrypted database at its next connection.
 */
export function DevicesCard() {
  const { user } = useAuth();
  const { lang } = useI18n();
  const qc = useQueryClient();
  const { data: devices = [], isLoading } = useQuery({
    queryKey: ["user-devices", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_devices")
        .select("id, name, platform, app_version, created_at, last_seen_at, revoked_at")
        .eq("user_id", user!.id)
        .order("last_seen_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Device[];
    },
  });

  const revoke = async (d: Device) => {
    if (!confirm(`Révoquer « ${d.name} » ? Ses données locales seront effacées à sa prochaine connexion.`)) return;
    const { error } = await supabase
      .from("user_devices")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", d.id);
    if (error) return toast.error(error.message);
    toast.success("Ordinateur révoqué");
    qc.invalidateQueries({ queryKey: ["user-devices", user?.id] });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Laptop className="h-5 w-5 text-primary" /> Ordinateurs (MediLink Desktop)
        </CardTitle>
        <CardDescription>
          Postes où votre compte est utilisable hors ligne. En cas de perte ou de vol, révoquez le poste :
          sa base locale chiffrée sera effacée dès qu'il se reconnectera.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        ) : devices.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun ordinateur activé.</p>
        ) : (
          <ul className="divide-y">
            {devices.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-medium">
                    {d.name}
                    {d.revoked_at && <Badge variant="destructive">Révoqué</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {d.platform} · v{d.app_version} · vu le {formatDateTime(d.last_seen_at, lang)}
                  </p>
                </div>
                {!d.revoked_at && (
                  <Button variant="outline" size="sm" onClick={() => revoke(d)}>
                    Révoquer
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
