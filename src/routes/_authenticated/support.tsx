import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { listMyTickets, createTicket } from "@/lib/support.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/support")({ component: SupportPage });

function SupportPage() {
  const router = useRouter();
  const list = useServerFn(listMyTickets);
  const create = useServerFn(createTicket);
  const { data, refetch } = useQuery({ queryKey: ["my-tickets"], queryFn: () => list() });
  const [subject, setSubject] = useState(""); const [body, setBody] = useState("");

  const submit = async () => {
    if (!subject.trim() || !body.trim()) return;
    await create({ data: { subject, body, category: "general", priority: "normal" } });
    setSubject(""); setBody(""); refetch();
  };

  return (
    <div className="container mx-auto py-6 space-y-4 max-w-3xl">
      <h1 className="text-2xl font-semibold">Support</h1>
      <Card className="p-4 space-y-3">
        <Input placeholder="Sujet" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <Textarea placeholder="Décrivez votre problème…" value={body} onChange={(e) => setBody(e.target.value)} rows={4} />
        <Button onClick={submit}>Créer le ticket</Button>
      </Card>
      <div className="space-y-2">
        {(data ?? []).map((t: any) => (
          <Card key={t.id} className="p-3 flex justify-between">
            <div>
              <div className="font-medium">{t.subject}</div>
              <div className="text-xs text-muted-foreground">{t.status} · {t.priority}</div>
            </div>
            <div className="text-xs text-muted-foreground">{new Date(t.updated_at).toLocaleString()}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}
