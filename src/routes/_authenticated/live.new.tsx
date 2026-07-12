import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { createLiveStream } from "@/lib/live.functions";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/live/new")({
  component: NewLive,
});

function NewLive() {
  const nav = useNavigate();
  const create = useMutation({ mutationFn: useServerFn(createLiveStream) });
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<"social" | "medical">("social");

  const onStart = async () => {
    if (!title.trim()) {
      toast.error("Titre requis");
      return;
    }
    try {
      const res = await create.mutateAsync({
        data: { title: title.trim(), description: description.trim() || undefined, category },
      });
      toast.success("Live créé");
      nav({ to: "/live/$id", params: { id: res.id } });
    } catch (e: any) {
      toast.error(e.message ?? "Impossible de créer le live");
    }
  };

  return (
    <div className="container mx-auto max-w-lg space-y-4 py-6">
      <h1 className="text-2xl font-semibold">Nouveau live</h1>
      <Card className="space-y-4 p-4">
        <div>
          <Label>Titre</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        </div>
        <div>
          <Label>Description</Label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
          />
        </div>
        <div>
          <Label>Catégorie</Label>
          <Select value={category} onValueChange={(v) => setCategory(v as "social" | "medical")}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="social">Social</SelectItem>
              <SelectItem value="medical">
                Médical (réservé aux professionnels vérifiés)
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button onClick={onStart} disabled={create.isPending}>
          {create.isPending ? "Création…" : "Démarrer le live"}
        </Button>
      </Card>
    </div>
  );
}
