import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ragQuery, ingestCorpusChunk } from "@/lib/rag.functions";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useI18n, fmt, errorText } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/rag")({ component: RagPage });

function RagPage() {
  const { t } = useI18n();
  const ask = useServerFn(ragQuery);
  const ingest = useServerFn(ingestCorpusChunk);

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<{ answer: string; citations: any[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const [sourceId, setSourceId] = useState("");
  const [chunk, setChunk] = useState("");
  const [citation, setCitation] = useState("");

  const [newSrcName, setNewSrcName] = useState("");

  const runAsk = async () => {
    setBusy(true);
    try {
      setAnswer(await ask({ data: { question, k: 5 } }));
    } finally {
      setBusy(false);
    }
  };

  const runIngest = async () => {
    try {
      await ingest({
        data: { source_id: sourceId, content: chunk, citation: citation || undefined },
      });
      toast.success(t("rag_ingested"));
      setChunk("");
    } catch (e) {
      toast.error(errorText(e, t));
    }
  };

  const createSource = async () => {
    const { data, error } = await supabase
      .from("corpus_sources")
      .insert({ name: newSrcName, language: "fr" })
      .select("id")
      .single();
    if (error) return toast.error(error.message);
    setSourceId(data!.id);
    setNewSrcName("");
    toast.success(t("rag_source_created"));
  };

  return (
    <div className="container mx-auto py-6 space-y-4 max-w-4xl">
      <h1 className="text-2xl font-semibold">{t("adm_tile_rag")}</h1>

      <Card className="p-4 space-y-2">
        <div className="font-medium text-sm">{t("rag_ask_title")}</div>
        <Textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t("rag_ask_ph")}
        />
        <Button onClick={runAsk} disabled={busy || question.length < 3}>
          {t("rag_ask")}
        </Button>
        {answer && (
          <div className="mt-3 space-y-2">
            <div className="text-sm whitespace-pre-wrap">{answer.answer}</div>
            <div className="text-xs text-muted-foreground">
              {fmt(t("rag_citations"), { count: answer.citations.length })}
            </div>
            {answer.citations.map((c: any, i: number) => (
              <Card key={i} className="p-2 text-xs">
                <div className="font-mono">[{i + 1}]</div>
                {c.content}
              </Card>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4 space-y-2">
        <div className="font-medium text-sm">{t("rag_source_title")}</div>
        <div className="flex gap-2">
          <Input
            value={newSrcName}
            onChange={(e) => setNewSrcName(e.target.value)}
            placeholder={t("rag_source_ph")}
          />
          <Button onClick={createSource} disabled={!newSrcName}>
            {t("common_create")}
          </Button>
        </div>
      </Card>

      <Card className="p-4 space-y-2">
        <div className="font-medium text-sm">{t("rag_ingest_title")}</div>
        <Input
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
          placeholder="source_id (UUID)"
        />
        <Textarea
          value={chunk}
          onChange={(e) => setChunk(e.target.value)}
          placeholder={t("rag_content_ph")}
          rows={6}
        />
        <Input
          value={citation}
          onChange={(e) => setCitation(e.target.value)}
          placeholder={t("rag_citation_ph")}
        />
        <Button onClick={runIngest} disabled={!sourceId || chunk.length < 10}>
          {t("rag_ingest")}
        </Button>
      </Card>
    </div>
  );
}
