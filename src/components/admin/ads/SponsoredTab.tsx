import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { adminListSponsored, adminDecideSponsored, adminGetProofUrl } from "@/lib/ads.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, CheckCircle2, XCircle, FileText } from "lucide-react";
import { useI18n, fmt, errorText } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";

// ============ Sponsored Posts Tab ============
export function SponsoredTab() {
  const { t } = useI18n();
  const listFn = useServerFn(adminListSponsored);
  const decideFn = useServerFn(adminDecideSponsored);
  const proofFn = useServerFn(adminGetProofUrl);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const reload = () => {
    setLoading(true);
    listFn({})
      .then((r) => {
        setItems(r.items ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };
  useEffect(() => {
    reload();
  }, []);

  const decide = async (id: string, action: "approve" | "reject") => {
    setBusy(id);
    try {
      const reason = action === "reject" ? prompt(t("ads_reject_reason")) || "" : undefined;
      await decideFn({ data: { sponsored_post_id: id, action, rejection_reason: reason } });
      toast.success(action === "approve" ? t("ads_post_activated") : t("cps_rejected"));
      reload();
    } catch (e) {
      toast.error(errorText(e, t));
    } finally {
      setBusy(null);
    }
  };

  const openProof = async (path: string) => {
    try {
      const { url } = await proofFn({ data: { path } });
      if (url) window.open(url, "_blank");
    } catch {
      toast.error(t("ads_proof_failed"));
    }
  };

  if (loading) return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;

  return (
    <div className="space-y-3">
      {items.length === 0 && (
        <div className="text-center text-muted-foreground">{t("ads_no_requests")}</div>
      )}
      {items.map((sp) => {
        const order = (sp.ad_orders ?? [])[0];
        const post = sp.social_posts;
        return (
          <Card key={sp.id}>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    sp.status === "active"
                      ? "default"
                      : sp.status === "pending_review"
                        ? "secondary"
                        : sp.status === "rejected"
                          ? "destructive"
                          : "outline"
                  }
                >
                  {statusLabel(t, sp.status)}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {fmt(t("ads_package_line"), {
                    amount: `${sp.budget_amount} ${sp.currency}`,
                    views: sp.impressions_paid,
                  })}
                </span>
              </div>
              {post && (
                <div className="rounded-md border bg-muted/30 p-3 text-sm">
                  {post.image_url && (
                    <img src={post.image_url} alt="" className="mb-2 max-h-32 rounded" />
                  )}
                  <div className="line-clamp-3 whitespace-pre-wrap">{post.content}</div>
                </div>
              )}
              {(sp.target_roles?.length ||
                sp.target_cities?.length ||
                sp.target_keywords?.length) && (
                <div className="flex flex-wrap gap-1 text-xs">
                  {sp.target_roles?.map((r: string) => (
                    <Badge key={r} variant="outline">
                      {r}
                    </Badge>
                  ))}
                  {sp.target_cities?.map((c: string) => (
                    <Badge key={c} variant="outline">
                      📍 {c}
                    </Badge>
                  ))}
                  {sp.target_keywords?.map((k: string) => (
                    <Badge key={k} variant="outline">
                      #{k}
                    </Badge>
                  ))}
                </div>
              )}
              {order && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-muted-foreground">
                    {fmt(t("ads_order_line"), {
                      status: statusLabel(t, order.status),
                      provider: order.provider,
                    })}
                  </span>
                  {order.payment_proof_path && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openProof(order.payment_proof_path)}
                    >
                      <FileText className="h-3 w-3" /> {t("so_proof")}
                    </Button>
                  )}
                </div>
              )}
              {sp.rejection_reason && (
                <div className="text-xs text-destructive">
                  {t("ui_reason")} {sp.rejection_reason}
                </div>
              )}
              {(sp.status === "pending_review" || sp.status === "pending_payment") && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={busy === sp.id}
                    onClick={() => decide(sp.id, "approve")}
                  >
                    <CheckCircle2 className="h-4 w-4" /> {t("approve")}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy === sp.id}
                    onClick={() => decide(sp.id, "reject")}
                  >
                    <XCircle className="h-4 w-4" /> {t("common_reject")}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
