import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sparkles, Loader2 } from "lucide-react";
import { generateBlogArticle } from "@/lib/blog-ai.functions";

export type GeneratedArticle = {
  title: string;
  slug: string;
  excerpt: string;
  content_md: string;
  tags: string[];
  seo_title: string;
  seo_description: string;
};

export function AiArticleDialog({
  open,
  onOpenChange,
  onGenerated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onGenerated: (article: GeneratedArticle) => void;
}) {
  const fn = useServerFn(generateBlogArticle);
  const [topic, setTopic] = useState("");
  const [language, setLanguage] = useState<"fr" | "ar">("fr");
  const [tone, setTone] = useState<"professional" | "friendly" | "educational" | "promotional">(
    "professional",
  );
  const [length, setLength] = useState<"short" | "medium" | "long">("medium");

  const mut = useMutation({
    mutationFn: () =>
      fn({ data: { topic: topic.trim(), language, tone, length } }),
    onSuccess: (res) => {
      onGenerated({
        title: res.title,
        slug: res.slug,
        excerpt: res.excerpt,
        content_md: res.content_md,
        tags: res.tags,
        seo_title: res.seo_title,
        seo_description: res.seo_description,
      });
      toast.success("Article généré ! Relisez et ajustez avant de publier.");
      onOpenChange(false);
      setTopic("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" /> Générer un article avec l'IA
          </DialogTitle>
          <DialogDescription>
            Décrivez le sujet, l'IA rédige un brouillon complet (titre, contenu, SEO, tags).
            Vous restez l'auteur et pouvez tout modifier avant publication.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>Sujet ou brief</Label>
            <Textarea
              rows={4}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ex: Conseils pour bien gérer l'hypertension au quotidien — public 50+, ton rassurant."
              maxLength={400}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Langue</Label>
              <Select value={language} onValueChange={(v) => setLanguage(v as "fr" | "ar")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fr">Français</SelectItem>
                  <SelectItem value="ar">العربية</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Ton</Label>
              <Select value={tone} onValueChange={(v) => setTone(v as typeof tone)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="professional">Professionnel</SelectItem>
                  <SelectItem value="friendly">Chaleureux</SelectItem>
                  <SelectItem value="educational">Pédagogique</SelectItem>
                  <SelectItem value="promotional">Promotionnel</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Longueur</Label>
              <Select value={length} onValueChange={(v) => setLength(v as typeof length)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="short">Court</SelectItem>
                  <SelectItem value="medium">Moyen</SelectItem>
                  <SelectItem value="long">Long</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button
            onClick={() => mut.mutate()}
            disabled={mut.isPending || topic.trim().length < 3}
          >
            {mut.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Génération…
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" /> Générer
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
