import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/sso")({ component: SsoPage });

function SsoPage() {
  const { t } = useI18n();
  const { data, refetch } = useQuery({
    queryKey: ["sso-links"],
    queryFn: async () => (await supabase.from("tenant_sso_links").select("*")).data ?? [],
  });
  const [domain, setDomain] = useState("");
  const [metaUrl, setMetaUrl] = useState("");
  const add = async () => {
    if (!domain || !metaUrl) return;
    await supabase.from("tenant_sso_links").insert({ domain, metadata_url: metaUrl });
    setDomain("");
    setMetaUrl("");
    refetch();
  };
  return (
    <div className="container mx-auto py-6 space-y-4 max-w-3xl">
      <h1 className="text-2xl font-semibold">{t("sso_title")}</h1>
      <Card className="p-4 space-y-2">
        <Input
          placeholder={t("sso_domain_ph")}
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
        />
        <Input
          placeholder={t("sso_metadata_ph")}
          value={metaUrl}
          onChange={(e) => setMetaUrl(e.target.value)}
        />
        <Button onClick={add}>{t("common_add")}</Button>
      </Card>
      <div className="space-y-2">
        {(data ?? []).map((l: any) => (
          <Card key={l.id} className="p-3 flex justify-between">
            <div>
              <div className="font-medium">{l.domain}</div>
              <div className="text-xs text-muted-foreground">{l.metadata_url}</div>
            </div>
            <div className="text-xs">{l.active ? t("active") : t("inactive")}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}
