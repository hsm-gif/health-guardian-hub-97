import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Globe,
  LogOut,
  Trash2,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/lib/auth";
import { useI18n, LANGS, fmt, errorText } from "@/lib/i18n";
import { requestAccountDeletion } from "@/lib/patient-account.functions";

export const Route = createFileRoute("/_authenticated/settings/account")({
  head: () => ({
    meta: [
      { title: "Paramètres" },
      { name: "description", content: "Gérer votre langue, mot de passe et compte." },
    ],
  }),
  component: SettingsAccountPage,
});

function SettingsAccountPage() {
  const { signOut } = useAuth();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const deleteFn = useServerFn(requestAccountDeletion);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleLogout = async () => {
    await signOut();
    navigate({ to: "/" });
  };

  const handleDelete = async () => {
    if (confirmText.trim() !== t("settings_delete_word")) return;
    setSubmitting(true);
    try {
      await deleteFn({ data: { confirm: "SUPPRIMER" } });
      toast.success(t("settings_deleted"));
      await signOut();
      navigate({ to: "/" });
    } catch (e) {
      toast.error(errorText(e, t, "settings_delete_failed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto max-w-2xl p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon">
          <Link to="/patient" aria-label={t("nav_back")}>
            <ChevronLeft className="h-5 w-5" />
          </Link>
        </Button>
        <h1 className="text-xl font-semibold">{t("settings")}</h1>
      </div>

      <Card className="p-4 space-y-3">
        <div className="flex items-center gap-3">
          <Globe className="h-5 w-5 text-primary" />
          <Label className="flex-1">{t("language")}</Label>
          <Select value={lang} onValueChange={(v) => setLang(v as any)}>
            <SelectTrigger aria-label={t("language")} className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LANGS.map((l) => (
                <SelectItem key={l.code} value={l.code}>
                  <span className="me-1">{l.flag}</span>
                  {l.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Card>

      <Card>
        <Link
          to="/change-password"
          className="flex items-center gap-3 p-4 hover:bg-accent rounded-md"
        >
          <KeyRound className="h-5 w-5 text-primary" />
          <span className="flex-1">{t("change_password_now")}</span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>
      </Card>

      <Card>
        <Link
          to="/settings/data"
          className="flex items-center gap-3 p-4 hover:bg-accent rounded-md"
        >
          <ShieldCheck className="h-5 w-5 text-primary" />
          <span className="flex-1">{t("md_title")}</span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>
      </Card>

      <Card>
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 p-4 hover:bg-accent rounded-md text-start"
        >
          <LogOut className="h-5 w-5 text-primary" />
          <span className="flex-1">{t("logout")}</span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </button>
      </Card>

      <Card>
        <button
          onClick={() => setConfirmOpen(true)}
          className="flex w-full items-center gap-3 p-4 hover:bg-destructive/10 rounded-md text-start"
        >
          <Trash2 className="h-5 w-5 text-destructive" />
          <span className="flex-1 text-destructive">{t("settings_delete_account")}</span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </button>
      </Card>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("settings_delete_confirm_title")}</DialogTitle>
            <DialogDescription>
              {fmt(t("settings_delete_desc"), { word: t("settings_delete_word") })}
            </DialogDescription>
          </DialogHeader>
          <Input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={t("settings_delete_word")}
            autoFocus
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={confirmText.trim() !== t("settings_delete_word") || submitting}
            >
              {t("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
