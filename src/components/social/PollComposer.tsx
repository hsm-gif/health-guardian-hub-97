import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Plus, Trash2, BarChart3 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { createPostWithPoll } from "@/lib/social-polls.functions";

const DURATIONS = [
  { value: "1", label: "1 heure" },
  { value: "6", label: "6 heures" },
  { value: "24", label: "1 jour" },
  { value: "72", label: "3 jours" },
  { value: "168", label: "7 jours" },
];

export function PollComposer({
  open,
  onOpenChange,
  trigger,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  trigger?: React.ReactNode;
}) {
  const qc = useQueryClient();
  const submit = useServerFn(createPostWithPoll);

  const [content, setContent] = useState("");
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [duration, setDuration] = useState("24");
  const [allowMultiple, setAllowMultiple] = useState(false);

  const reset = () => {
    setContent(""); setQuestion(""); setOptions(["", ""]);
    setDuration("24"); setAllowMultiple(false);
  };

  const mutation = useMutation({
    mutationFn: () =>
      submit({
        data: {
          content: content.trim(),
          audience: "public",
          question: question.trim(),
          options: options.map((o) => o.trim()).filter(Boolean),
          duration_hours: Number(duration),
          allow_multiple: allowMultiple,
        },
      }),
    onSuccess: () => {
      toast.success("Sondage publié");
      reset();
      onOpenChange(false);
      qc.invalidateQueries({ queryKey: ["social_posts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const validOptions = options.map((o) => o.trim()).filter(Boolean);
  const canSubmit =
    content.trim().length > 0 &&
    question.trim().length > 0 &&
    validOptions.length >= 2;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger}
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary" /> Créer un sondage
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label className="text-xs">Publication</Label>
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Contexte du sondage..."
              rows={2}
              maxLength={1000}
            />
          </div>

          <div>
            <Label className="text-xs">Question</Label>
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Quelle est votre opinion ?"
              maxLength={200}
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Options ({validOptions.length}/4)</Label>
            {options.map((opt, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  value={opt}
                  onChange={(e) => {
                    const next = [...options];
                    next[i] = e.target.value;
                    setOptions(next);
                  }}
                  placeholder={`Option ${i + 1}`}
                  maxLength={80}
                />
                {options.length > 2 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    type="button"
                    onClick={() => setOptions(options.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
            {options.length < 4 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setOptions([...options, ""])}
              >
                <Plus className="h-3.5 w-3.5" /> Ajouter une option
              </Button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="flex-1">
              <Label className="text-xs">Durée</Label>
              <Select value={duration} onValueChange={setDuration}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DURATIONS.map((d) => (
                    <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 pt-5">
              <Switch
                id="multi"
                checked={allowMultiple}
                onCheckedChange={setAllowMultiple}
              />
              <Label htmlFor="multi" className="text-xs">Choix multiples</Label>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button disabled={!canSubmit || mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Publier"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
