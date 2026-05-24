
function GuestInvitePanel({
  teleconsultationId,
  open,
  onOpenChange,
}: {
  teleconsultationId: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const createFn = useServerFn(createGuestInvite);
  const listFn = useServerFn(listGuestInvites);
  const revokeFn = useServerFn(revokeGuestInvite);

  const [guestName, setGuestName] = useState("");
  const [guestRole, setGuestRole] = useState<
    "family" | "translator" | "second_opinion" | "other"
  >("family");
  const [ttlHours, setTtlHours] = useState(2);
  const [creating, setCreating] = useState(false);

  const { data, refetch } = useQuery({
    queryKey: ["tc-guest-invites", teleconsultationId],
    queryFn: () => listFn({ data: { teleconsultationId } }),
    enabled: open,
  });

  const invites = data?.invites ?? [];

  const handleCreate = async () => {
    if (!guestName.trim()) return;
    setCreating(true);
    try {
      await createFn({
        data: {
          teleconsultationId,
          guestName: guestName.trim(),
          guestRole,
          ttlHours,
        },
      });
      setGuestName("");
      toast.success("Invitation créée");
      refetch();
    } catch (e) {
      toast.error((e as Error).message ?? "Erreur");
    } finally {
      setCreating(false);
    }
  };

  const copy = (token: string) => {
    const url = `${window.location.origin}/g/${token}`;
    navigator.clipboard.writeText(url);
    toast.success("Lien copié");
  };

  const handleRevoke = async (inviteId: string) => {
    await revokeFn({ data: { inviteId } });
    toast.success("Invitation révoquée");
    refetch();
  };

  const statusOf = (i: { revoked_at: string | null; used_at: string | null; expires_at: string }) => {
    if (i.revoked_at) return { label: "Révoqué", variant: "destructive" as const };
    if (new Date(i.expires_at).getTime() < Date.now())
      return { label: "Expiré", variant: "secondary" as const };
    if (i.used_at) return { label: "Utilisé", variant: "default" as const };
    return { label: "Actif", variant: "default" as const };
  };

  const roleLabel: Record<string, string> = {
    family: "Proche / Famille",
    translator: "Traducteur",
    second_opinion: "Second avis",
    other: "Autre",
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-4 w-4" /> Inviter un participant
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 border-b pb-4">
          <div className="space-y-2">
            <Label htmlFor="guest-name">Nom de l'invité</Label>
            <Input
              id="guest-name"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Ex. Mme Dupont"
              maxLength={120}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Rôle</Label>
              <Select value={guestRole} onValueChange={(v) => setGuestRole(v as typeof guestRole)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="family">Proche / Famille</SelectItem>
                  <SelectItem value="translator">Traducteur</SelectItem>
                  <SelectItem value="second_opinion">Second avis (confrère)</SelectItem>
                  <SelectItem value="other">Autre</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ttl">Validité (heures)</Label>
              <Input
                id="ttl"
                type="number"
                min={1}
                max={48}
                value={ttlHours}
                onChange={(e) => setTtlHours(Math.max(1, Math.min(48, Number(e.target.value) || 2)))}
              />
            </div>
          </div>
          <Button onClick={handleCreate} disabled={creating || !guestName.trim()} className="w-full">
            {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Générer un lien d'invitation
          </Button>
          <p className="text-xs text-muted-foreground">
            L'invité rejoint via un lien unique — sans création de compte.
          </p>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto">
          {invites.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Aucune invitation pour cette séance.
            </p>
          ) : (
            invites.map((i) => {
              const s = statusOf(i);
              return (
                <div
                  key={i.id}
                  className="flex items-center gap-2 rounded-md border p-2 text-sm"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{i.guest_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {roleLabel[i.guest_role] ?? i.guest_role} · expire le{" "}
                      {new Date(i.expires_at).toLocaleString("fr-FR")}
                    </div>
                  </div>
                  <Badge variant={s.variant}>{s.label}</Badge>
                  {s.label === "Actif" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => copy(i.token)}
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRevoke(i.id)}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
