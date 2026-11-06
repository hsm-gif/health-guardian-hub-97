import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { listMyTickets, createTicket } from "@/lib/support.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/support")({ component: SupportPage });

function SupportPage() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const list = useServerFn(listMyTickets);
  const create = useServerFn(createTicket);
  const { data, refetch } = useQuery({ queryKey: ["my-tickets"], queryFn: () => list() });
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  const submit = async () => {
    if (!subject.trim() || !body.trim()) return;
    await create({ data: { subject, body, category: "general", priority: "normal" } });
    setSubject("");
    setBody("");
    refetch();
  };

  return (
    <div className="container mx-auto py-6 space-y-4 max-w-3xl">
      <h1 className="text-2xl font-semibold">{t("support_title")}</h1>
      <Card className="p-4 space-y-3">
        <Input
          placeholder={t("support_subject")}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
        <Textarea
          placeholder={t("support_body_placeholder")}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={4}
        />
        <Button onClick={submit}>{t("support_create")}</Button>
      </Card>
      <div className="space-y-2">
        {(data ?? []).map((tk: any) => (
          <Card key={tk.id} className="p-3 flex justify-between">
            <div>
              <div className="font-medium">{tk.subject}</div>
              <div className="text-xs text-muted-foreground">
                {statusLabel(t, tk.status)} · {tk.priority}
              </div>
            </div>
            <div className="text-xs text-muted-foreground">
              {formatDateTime(tk.updated_at, lang)}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
