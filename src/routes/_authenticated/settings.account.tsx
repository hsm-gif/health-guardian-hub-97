import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Globe, LogOut, Trash2, KeyRound } from "lucide-react";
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
import { useI18n, LANGS } from "@/lib/i18n";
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
  const { lang, setLang } = useI18n();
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
    if (confirmText !== "SUPPRIMER") return;
    setSubmitting(true);
    try {
      await deleteFn({ data: { confirm: "SUPPRIMER" } });
      toast.success("Compte supprimé. Vous allez être déconnecté.");
      await signOut();
      navigate({ to: "/" });
    } catch (e: any) {
      toast.error(e?.message ?? "Échec de la suppression");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto max-w-2xl p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon"><Link to="/patient"><ChevronLeft className="h-5 w-5" /></Link></Button>
        <h1 className="text-xl font-semibold">Paramètres</h1>
      </div>

      <Card className="p-4 space-y-3">
        <div className="flex items-center gap-3">
          <Globe className="h-5 w-5 text-primary" />
          <Label className="flex-1">Langue</Label>
          <Select value={lang} onValueChange={(v) => setLang(v as any)}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              {LANGS.map((l) => (
                <SelectItem key={l.code} value={l.code}>
                  <span className="mr-1">{l.flag}</span>{l.label}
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
          <span className="flex-1">Changer le mot de passe</span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>
      </Card>

      <Card>
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 p-4 hover:bg-accent rounded-md text-start"
        >
          <LogOut className="h-5 w-5 text-primary" />
          <span className="flex-1">Se déconnecter</span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </button>
      </Card>

      <Card>
        <button
          onClick={() => setConfirmOpen(true)}
          className="flex w-full items-center gap-3 p-4 hover:bg-destructive/10 rounded-md text-start"
        >
          <Trash2 className="h-5 w-5 text-destructive" />
          <span className="flex-1 text-destructive">Supprimer mon compte</span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </button>
      </Card>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Supprimer mon compte ?</DialogTitle>
            <DialogDescription>
              Cette action désactivera votre compte. Vous disposez de 30 jours pour la
              révoquer en contactant le support. Tapez <strong>SUPPRIMER</strong> pour confirmer.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="SUPPRIMER"
            autoFocus
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>Annuler</Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={confirmText !== "SUPPRIMER" || submitting}
            >
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
