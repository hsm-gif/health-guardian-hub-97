import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, KeyRound, Copy, Trash2 } from "lucide-react";
import { createApiKey, listApiKeys, revokeApiKey } from "@/lib/api-keys.functions";
import { useI18n, fmt, errorText } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/api-keys")({
  component: AdminApiKeys,
});

const SCOPES = [
  "read",
  "write",
  "appointments:read",
  "appointments:write",
  "patients:read",
  "orders:read",
] as const;

function AdminApiKeys() {
  const { t } = useI18n();
  const fetchList = useServerFn(listApiKeys);
  const createFn = useServerFn(createApiKey);
  const revokeFn = useServerFn(revokeApiKey);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["read"]);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetchList({});
      setRows(r.keys);
    } catch (e) {
      toast.error(errorText(e, t));
    }
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const toggleScope = (s: string) =>
    setScopes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));

  const submit = async () => {
    if (!name.trim() || scopes.length === 0) {
      toast.error(t("apik_required"));
      return;
    }
    setBusy(true);
    try {
      const r = await createFn({ data: { name: name.trim(), scopes: scopes } });
      setNewToken(r.token);
      setName("");
      setScopes(["read"]);
      await load();
    } catch (e) {
      toast.error(errorText(e, t));
    }
    setBusy(false);
  };

  return (
    <div className="container mx-auto max-w-5xl py-8 px-4 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <KeyRound className="h-7 w-7 text-primary" /> {t("adm_tile_api_keys")}
        </h1>
        <Button asChild variant="outline">
          <Link to="/admin">{t("adm_back")}</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("apik_create")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>{t("common_name")}</Label>
            <Input
              aria-label={t("common_name")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("apik_name_ph")}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t("apik_scopes")}</Label>
            <div className="flex flex-wrap gap-2">
              {SCOPES.map((s) => (
                <Badge
                  key={s}
                  variant={scopes.includes(s) ? "default" : "outline"}
                  onClick={() => toggleScope(s)}
                  className="cursor-pointer"
                >
                  {s}
                </Badge>
              ))}
            </div>
          </div>
          <Button onClick={submit} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />} {t("common_generate")}
          </Button>
          {newToken && (
            <div className="rounded-md border border-primary/40 bg-primary/5 p-3 space-y-2">
              <p className="text-sm font-medium">{t("apik_copy_once")}</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-xs break-all">{newToken}</code>
                <Button
                  aria-label={t("a11y_copy")}
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard.writeText(newToken);
                    toast.success(t("copied"));
                  }}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setNewToken(null)}>
                {t("apik_close")}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("apik_active")}</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("apik_none")}</p>
          ) : (
            <div className="space-y-2">
              {rows.map((r) => (
                <div key={r.id} className="flex items-center justify-between border rounded-md p-3">
                  <div className="space-y-1">
                    <p className="font-medium">
                      {r.name}{" "}
                      {r.revoked_at && (
                        <Badge variant="destructive" className="ml-2">
                          {t("apik_revoked_badge")}
                        </Badge>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {fmt(t("apik_meta"), {
                        prefix: r.key_prefix,
                        scopes: (r.scopes ?? []).join(", "),
                        rate: r.rate_limit_per_min,
                      })}
                    </p>
                  </div>
                  {!r.revoked_at && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await revokeFn({ data: { id: r.id } });
                        toast.success(t("apik_revoked"));
                        load();
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
