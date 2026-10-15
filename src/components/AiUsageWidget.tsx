import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { getMyAiUsage } from "@/lib/blog-ai.functions";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Sparkles, ImageIcon, Crown } from "lucide-react";
import { useI18n, fmt as fmtText } from "@/lib/i18n";
import { localeFor } from "@/lib/format";

function fmt(n: number) {
  return new Intl.NumberFormat("fr-FR").format(n);
}

export function AiUsageWidget({ compact = false }: { compact?: boolean }) {
  const { t, lang } = useI18n();
  const fn = useServerFn(getMyAiUsage);
  const { data } = useQuery({
    queryKey: ["ai-usage", "me"],
    queryFn: () => fn(),
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  });

  if (!data) return null;

  const tokenPct =
    data.text_tokens_monthly > 0
      ? Math.min(100, Math.round((data.text_tokens_used / data.text_tokens_monthly) * 100))
      : 0;
  const imgPct =
    data.image_count_monthly > 0
      ? Math.min(100, Math.round((data.image_count_used / data.image_count_monthly) * 100))
      : 0;

  const periodEnd = new Date(data.period_end).toLocaleDateString(localeFor(lang), {
    day: "numeric",
    month: "long",
  });

  return (
    <Card className={compact ? "border-dashed" : undefined}>
      <CardContent className={compact ? "space-y-3 p-4" : "space-y-4 p-6"}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Crown className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">{t("ai_usage_title")}</span>
            <Badge variant="secondary" className="capitalize">
              {data.plan_name}
            </Badge>
          </div>
          <Link to="/pricing" className="text-xs font-medium text-primary hover:underline">
            {t("ai_usage_upgrade")}
          </Link>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5" /> {t("ai_usage_tokens")}
            </span>
            <span className="font-mono">
              {fmt(data.text_tokens_used)} / {fmt(data.text_tokens_monthly)}
            </span>
          </div>
          <Progress value={tokenPct} />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <ImageIcon className="h-3.5 w-3.5" /> {t("ai_usage_images")}
            </span>
            <span className="font-mono">
              {fmt(data.image_count_used)} / {fmt(data.image_count_monthly)}
            </span>
          </div>
          <Progress value={imgPct} />
        </div>

        <p className="text-[11px] text-muted-foreground">
          {fmtText(t("ai_quota_reset_on"), { date: periodEnd })}
        </p>
      </CardContent>
    </Card>
  );
}
