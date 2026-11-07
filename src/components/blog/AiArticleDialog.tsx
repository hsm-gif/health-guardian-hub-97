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
import { useI18n } from "@/lib/i18n";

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
  const { t } = useI18n();
  const fn = useServerFn(generateBlogArticle);
  const [topic, setTopic] = useState("");
  const [language, setLanguage] = useState<"fr" | "ar">("fr");
  const [tone, setTone] = useState<"professional" | "friendly" | "educational" | "promotional">(
    "professional",
  );
  const [length, setLength] = useState<"short" | "medium" | "long">("medium");

  const mut = useMutation({
    mutationFn: () => fn({ data: { topic: topic.trim(), language, tone, length } }),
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
      toast.success(t("ai_article_done"));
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
            <Sparkles className="h-5 w-5 text-primary" /> {t("ai_article_title")}
          </DialogTitle>
          <DialogDescription>
            {t("blog_ai_dialog_desc")}
            {t("ai_article_author")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>{t("ai_article_brief")}</Label>
            <Textarea
              aria-label={t("ai_article_brief")}
              rows={4}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={t("ai_article_brief_placeholder")}
              maxLength={400}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>{t("language")}</Label>
              <Select value={language} onValueChange={(v) => setLanguage(v as "fr" | "ar")}>
                <SelectTrigger aria-label={t("language")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fr">{t("ai_lang_fr")}</SelectItem>
                  <SelectItem value="ar">العربية</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("ai_tone")}</Label>
              <Select value={tone} onValueChange={(v) => setTone(v as typeof tone)}>
                <SelectTrigger aria-label={t("ai_tone")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="professional">{t("ai_tone_pro")}</SelectItem>
                  <SelectItem value="friendly">{t("ai_tone_warm")}</SelectItem>
                  <SelectItem value="educational">{t("ai_tone_edu")}</SelectItem>
                  <SelectItem value="promotional">{t("ai_tone_promo")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("ai_length")}</Label>
              <Select value={length} onValueChange={(v) => setLength(v as typeof length)}>
                <SelectTrigger aria-label={t("ai_length")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="short">{t("ai_short")}</SelectItem>
                  <SelectItem value="medium">{t("ai_medium")}</SelectItem>
                  <SelectItem value="long">{t("ai_long")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button onClick={() => mut.mutate()} disabled={mut.isPending || topic.trim().length < 3}>
            {mut.isPending ? (
              <>
                <Loader2 className="me-2 h-4 w-4 animate-spin" /> {t("ai_generating")}
              </>
            ) : (
              <>
                <Sparkles className="me-2 h-4 w-4" /> {t("common_generate")}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
