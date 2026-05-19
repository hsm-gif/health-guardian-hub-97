import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Loader2, Sparkles } from "lucide-react";

export const Route = createFileRoute("/_authenticated/ads/mine")({
  component: MySponsoredPage,
});

type Row = {
  id: string;
  post_id: string;
  status: string;
  budget_amount: number;
  currency: string;
  impressions_paid: number;
  impressions_served: number;
  clicks: number;
  rejection_reason: string | null;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
};

function MySponsoredPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("sponsored_posts")
      .select("*")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setRows((data ?? []) as Row[]);
        setLoading(false);
      });
  }, [user]);

  if (loading) {
    return <Loader2 className="mx-auto mt-12 h-8 w-8 animate-spin" />;
  }

  return (
    <div className="container mx-auto space-y-4 py-6">
      <div className="flex items-center gap-2">
        <Sparkles className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Mes publications sponsorisées</h1>
      </div>

      {rows.length === 0 && (
        <div className="rounded-lg border bg-muted/30 p-8 text-center text-sm text-muted-foreground">
          Vous n'avez encore sponsorisé aucune publication.
          <div className="mt-2">
            <Link to="/social" className="text-primary underline">
              Voir le fil
            </Link>
          </div>
        </div>
      )}

      {rows.map((r) => {
        const pct = r.impressions_paid ? Math.min(100, Math.round((r.impressions_served / r.impressions_paid) * 100)) : 0;
        return (
          <Card key={r.id}>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={
                  r.status === "active" ? "default" :
                  r.status === "rejected" ? "destructive" :
                  "secondary"
                }>{r.status}</Badge>
                <span className="text-sm text-muted-foreground">
                  {r.budget_amount.toLocaleString()} {r.currency} · {r.impressions_paid.toLocaleString()} vues prévues
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span>{r.impressions_served.toLocaleString()} vues servies</span>
                  <span>{r.clicks} clics</span>
                </div>
                <Progress value={pct} />
              </div>
              {r.rejection_reason && (
                <div className="rounded-md bg-destructive/10 p-2 text-xs text-destructive">
                  Rejeté: {r.rejection_reason}
                </div>
              )}
              {r.starts_at && r.ends_at && (
                <div className="text-xs text-muted-foreground">
                  Du {new Date(r.starts_at).toLocaleDateString()} au {new Date(r.ends_at).toLocaleDateString()}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
