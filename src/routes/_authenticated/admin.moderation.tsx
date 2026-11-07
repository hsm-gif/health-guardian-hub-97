import { useState } from "react";
import { LoadMore, PAGE_SIZE } from "@/components/common/LoadMore";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useI18n, fmt } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/moderation")({
  component: ModerationPage,
});

function ModerationPage() {
  const { t } = useI18n();
  // Pages of 60 (P5 / A3): the whole queue was read in one request.
  const [pages, setPages] = useState(1);
  const {
    data: result,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["reports", pages],
    queryFn: async () => {
      const { data, count } = await supabase
        .from("post_reports")
        .select("*", { count: "exact" })
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .range(0, pages * PAGE_SIZE - 1);
      return { rows: data ?? [], total: count ?? 0 };
    },
    placeholderData: (prev) => prev,
  });
  const data = result?.rows;
  const decide = async (id: string, status: "resolved" | "rejected") => {
    await supabase.from("post_reports").update({ status }).eq("id", id);
    refetch();
  };
  return (
    <div className="container mx-auto py-6 space-y-4 max-w-4xl">
      <h1 className="text-2xl font-semibold">{t("mod_title")}</h1>
      {(data ?? []).map((r) => (
        <Card key={r.id} className="p-3 flex justify-between items-center">
          <div>
            <div className="text-sm font-medium">{r.reason}</div>
            <div className="text-xs text-muted-foreground">{r.details}</div>
            <div className="text-xs">{fmt(t("mod_post"), { id: r.post_id.slice(0, 8) })}</div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => decide(r.id, "rejected")}>
              {t("common_reject")}
            </Button>
            <Button size="sm" onClick={() => decide(r.id, "resolved")}>
              {t("mod_resolve")}
            </Button>
          </div>
        </Card>
      ))}
      {(data ?? []).length === 0 && (
        <p className="text-sm text-muted-foreground">{t("mod_none")}</p>
      )}
      <LoadMore
        shown={data?.length ?? 0}
        total={result?.total}
        hasMore={(data?.length ?? 0) < (result?.total ?? 0)}
        loading={isFetching}
        onMore={() => setPages((p) => p + 1)}
      />
    </div>
  );
}
