import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Globe2, Lock, EyeOff, Loader2 } from "lucide-react";
import { createGroup } from "@/lib/social-groups.functions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

type Privacy = "public" | "private" | "secret";

const OPTIONS: { value: Privacy; label: string; desc: string; icon: typeof Globe2 }[] = [
  { value: "public", label: "grp_privacy_public", desc: "grp_public_desc", icon: Globe2 },
  { value: "private", label: "grp_privacy_private", desc: "grp_private_desc", icon: Lock },
  { value: "secret", label: "grp_privacy_secret", desc: "grp_secret_desc", icon: EyeOff },
];

export function CreateGroupDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [privacy, setPrivacy] = useState<Privacy>("public");
  const qc = useQueryClient();
  const navigate = useNavigate();
  const create = useServerFn(createGroup);

  const mutation = useMutation({
    mutationFn: () =>
      create({ data: { name: name.trim(), description: description.trim() || null, privacy } }),
    onSuccess: (g) => {
      toast.success(t("grp_created"));
      qc.invalidateQueries({ queryKey: ["social_groups"] });
      onOpenChange(false);
      setName("");
      setDescription("");
      setPrivacy("public");
      navigate({ to: "/social/groups/$slug", params: { slug: g.slug } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("grp_create")}</DialogTitle>
          <DialogDescription>
            {t("grp_auto_admin")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="g-name">{t("grp_name")}</Label>
            <Input
              id="g-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder={t("grp_name_placeholder")}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-desc">{t("description")}</Label>
            <Textarea
              id="g-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder={t("grp_desc_placeholder")}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t("grp_privacy")}</Label>
            <div className="space-y-2">
              {OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = privacy === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPrivacy(opt.value)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-lg border p-3 text-start transition-colors",
                      active ? "border-primary bg-primary/5" : "hover:bg-accent",
                    )}
                  >
                    <Icon className="mt-0.5 h-4 w-4 text-primary" />
                    <div>
                      <div className="text-sm font-medium">{t(opt.label)}</div>
                      <div className="text-xs text-muted-foreground">{t(opt.desc)}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={name.trim().length < 3 || mutation.isPending}
          >
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("grp_create_btn")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
