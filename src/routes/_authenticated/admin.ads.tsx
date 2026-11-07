import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { adminListSponsored, adminDecideSponsored, adminGetProofUrl } from "@/lib/ads.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Loader2, Plus, Trash2, CheckCircle2, XCircle, ExternalLink, FileText } from "lucide-react";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { CURRENCY_OPTIONS } from "@/hooks/use-distinct-values";
import { useI18n, fmt, errorText } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";
import { PlatformAdsTab } from "@/components/admin/ads/PlatformAdsTab";
import { SponsoredTab } from "@/components/admin/ads/SponsoredTab";
import { PackagesTab } from "@/components/admin/ads/PackagesTab";
import { PlaylistsTab } from "@/components/admin/ads/PlaylistsTab";
import { StatsTab } from "@/components/admin/ads/StatsTab";

export const Route = createFileRoute("/_authenticated/admin/ads")({
  component: AdminAdsPage,
});

function AdminAdsPage() {
  const { t } = useI18n();
  const { isPlatformAdmin } = useAuth();

  if (!isPlatformAdmin) {
    return (
      <div className="container mx-auto py-12 text-center text-muted-foreground">
        {t("ads_admin_only")}
      </div>
    );
  }

  return (
    <div className="container mx-auto space-y-6 py-6">
      <div>
        <h1 className="text-2xl font-bold">{t("adm_tile_ads")}</h1>
        <p className="text-sm text-muted-foreground">{t("ads_subtitle")}</p>
      </div>

      <Tabs defaultValue="platform" className="space-y-4">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="platform">{t("disp_ads")}</TabsTrigger>
          <TabsTrigger value="sponsored">{t("ads_sponsored_posts")}</TabsTrigger>
          <TabsTrigger value="packages">{t("ads_packages")}</TabsTrigger>
          <TabsTrigger value="playlists">{t("ads_waiting_rooms")}</TabsTrigger>
          <TabsTrigger value="stats">{t("nav_analytics")}</TabsTrigger>
        </TabsList>

        <TabsContent value="platform">
          <PlatformAdsTab />
        </TabsContent>
        <TabsContent value="sponsored">
          <SponsoredTab />
        </TabsContent>
        <TabsContent value="packages">
          <PackagesTab />
        </TabsContent>
        <TabsContent value="playlists">
          <PlaylistsTab />
        </TabsContent>
        <TabsContent value="stats">
          <StatsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ============ Platform Ads Tab ============
