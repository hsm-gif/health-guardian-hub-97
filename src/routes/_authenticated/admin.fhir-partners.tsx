import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Copy, Plus, Power } from "lucide-react";
import { listFhirPartners, createFhirPartner, setFhirPartnerActive } from "@/lib/fhir.functions";
import { useI18n, errorText } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/fhir-partners")({
  component: FhirPartnersPage,
});

const ALL_SCOPES = ["Patient.read", "Encounter.read", "MedicationRequest.read", "HL7.write"];

function FhirPartnersPage() {
  const { t, lang } = useI18n();
  const listFn = useServerFn(listFhirPartners);
  const createFn = useServerFn(createFhirPartner);
  const toggleFn = useServerFn(setFhirPartnerActive);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["Patient.read"]);
  const [newKey, setNewKey] = useState<string | null>(null);

  const { data, refetch, isLoading } = useQuery({
    queryKey: ["fhir-partners"],
    queryFn: () => listFn({ data: undefined as never }),
  });

  const toggleScope = (s: string) =>
    setScopes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));

  const handleCreate = async () => {
    try {
      const res = await createFn({ data: { name: name.trim(), scopes } });
      setNewKey(res.apiKey);
      setName("");
      setScopes(["Patient.read"]);
      refetch();
    } catch (e) {
      toast.error(errorText(e, t, "error"));
    }
  };

  const copy = (s: string) => {
    navigator.clipboard.writeText(s);
    toast.success(t("copied"));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("fhir_title")}</h1>
          <p className="text-sm text-muted-foreground">{t("fhir_subtitle")}</p>
        </div>
        <Dialog
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) setNewKey(null);
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 me-2" /> {t("fhir_new")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{newKey ? t("fhir_key_generated") : t("fhir_create")}</DialogTitle>
            </DialogHeader>
            {newKey ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">{t("fhir_copy_now")}</p>
                <div className="flex gap-2">
                  <Input
                    aria-label={t("a11y_api_key")}
                    value={newKey}
                    readOnly
                    className="font-mono text-xs"
                  />
                  <Button
                    aria-label={t("a11y_copy")}
                    size="icon"
                    variant="outline"
                    onClick={() => copy(newKey)}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                <DialogFooter>
                  <Button
                    onClick={() => {
                      setOpen(false);
                      setNewKey(null);
                    }}
                  >
                    {t("common_close")}
                  </Button>
                </DialogFooter>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <Label htmlFor="pname">{t("fhir_partner_name")}</Label>
                  <Input
                    id="pname"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t("fhir_name_placeholder")}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("fhir_scopes")}</Label>
                  {ALL_SCOPES.map((s) => (
                    <label key={s} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={scopes.includes(s)}
                        onCheckedChange={() => toggleScope(s)}
                      />
                      <span className="font-mono">{s}</span>
                    </label>
                  ))}
                </div>
                <DialogFooter>
                  <Button onClick={handleCreate} disabled={!name.trim() || scopes.length === 0}>
                    {t("fhir_generate")}
                  </Button>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <p className="text-muted-foreground">{t("state_loading")}</p>
      ) : data?.items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            {t("fhir_none")}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {data?.items.map((p) => (
            <Card key={p.id}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-base">
                  <span>{p.name}</span>
                  <Badge variant={p.active ? "default" : "secondary"}>
                    {p.active ? t("fhir_active_lc") : t("fhir_disabled")}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="text-muted-foreground">
                  {t("fhir_prefix")} <span className="font-mono">{p.api_key_prefix}…</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {p.scopes.map((s: string) => (
                    <Badge key={s} variant="outline" className="font-mono">
                      {s}
                    </Badge>
                  ))}
                </div>
                <div className="text-xs text-muted-foreground">
                  {t("fhir_last_used")}{" "}
                  {p.last_used_at ? formatDateTime(p.last_used_at, lang) : t("fhir_never")}
                </div>
                <div className="pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await toggleFn({
                        data: { id: p.id, active: !p.active },
                      });
                      refetch();
                    }}
                  >
                    <Power className="h-3 w-3 me-1" />
                    {p.active ? t("fhir_disable") : t("fhir_enable")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("fhir_endpoints")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm font-mono">
          <div>GET /api/public/fhir/Patient/&#123;id&#125;</div>
          <div>POST /api/public/hl7/ingest ({t("fhir_header_required")})</div>
          <div className="text-muted-foreground font-sans text-xs">
            {t("fhir_auth")} <code>Authorization: Bearer fhir_…</code>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
