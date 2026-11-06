import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { pickAdsFor, recordImpression, recordClick } from "@/lib/ads.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useI18n, fmt } from "@/lib/i18n";

type Ad = Awaited<ReturnType<typeof pickAdsFor>>["ads"][number];

export function AdSlot({
  surface,
  count = 1,
  keywords,
  className = "",
}: {
  surface: "feed" | "sidebar" | "search" | "waiting_room";
  count?: number;
  keywords?: string[];
  className?: string;
}) {
  const pick = useServerFn(pickAdsFor);
  const impFn = useServerFn(recordImpression);
  const clickFn = useServerFn(recordClick);
  const [ads, setAds] = useState<Ad[]>([]);
  const [impMap, setImpMap] = useState<Record<string, string>>({});
  const seenRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    pick({ data: { surface, count, keywords } })
      .then((r) => {
        if (!cancelled) setAds(r.ads);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [surface, count, keywords?.join("|")]);

  // Log impression once per ad
  useEffect(() => {
    ads.forEach((ad) => {
      if (seenRef.current.has(ad.id)) return;
      seenRef.current.add(ad.id);
      impFn({
        data: { ad_id: ad.id, ad_kind: ad.kind, surface },
      })
        .then((r) => {
          if (r.impression_id) setImpMap((m) => ({ ...m, [ad.id]: r.impression_id! }));
        })
        .catch(() => undefined);
    });
  }, [ads]);

  if (ads.length === 0) return null;

  return (
    <div className={className}>
      {ads.map((ad) => (
        <AdCard
          key={ad.id}
          ad={ad}
          onClick={() => {
            clickFn({
              data: {
                ad_id: ad.id,
                impression_id: impMap[ad.id],
                link_url: ad.link_url ?? undefined,
              },
            }).catch(() => undefined);
          }}
        />
      ))}
    </div>
  );
}

function AdCard({ ad, onClick }: { ad: Ad; onClick: () => void }) {
  const { t } = useI18n();
  const body = (
    <Card className="overflow-hidden border-primary/20">
      {ad.media_type === "image" && ad.media_url && (
        <img src={ad.media_url} alt={ad.title} className="h-40 w-full object-cover" />
      )}
      {ad.media_type === "video" && ad.media_url && (
        <video
          src={ad.media_url}
          className="h-40 w-full object-cover"
          muted
          autoPlay
          loop
          playsInline
        />
      )}
      <div className="p-3">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="secondary" className="text-[10px]">
            {ad.kind === "sponsored" ? t("ad_sponsored") : t("nav_ads")}
          </Badge>
          <WhyAd reasons={ad.reasons} />
        </div>
        <h4 className="mt-2 font-medium text-sm line-clamp-2">{ad.title}</h4>
        {ad.description && (
          <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{ad.description}</p>
        )}
      </div>
    </Card>
  );

  if (!ad.link_url) return body;
  return (
    <a
      href={ad.link_url}
      target={ad.link_url.startsWith("http") ? "_blank" : undefined}
      rel="noreferrer"
      onClick={onClick}
      className="block"
    >
      {body}
    </a>
  );
}

function WhyAd({ reasons }: { reasons: string[] }) {
  const { t } = useI18n();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground"
          aria-label={t("ad_why")}
        >
          <Info className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="text-xs w-52">
        <div className="font-medium mb-1">{t("ad_why_title")}</div>
        {reasons.length > 0 ? (
          <ul className="list-disc ps-4 space-y-0.5">
            {reasons.map((r) => (
              <li key={r}>{fmt(t("ad_targeting"), { r })}</li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{t("ad_general")}</p>
        )}
      </PopoverContent>
    </Popover>
  );
}
