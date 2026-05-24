import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useServerFn } from "@tanstack/react-start";
import { createRFQ, listRFQs, getRFQ, inviteSuppliers, awardQuote, closeRFQ, listSuppliersForRFQ } from "@/lib/rfq.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Send, Trash2, Award, X, Copy } from "lucide-react";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { CURRENCY_OPTIONS, UNIT_DEFAULTS, useDistinctValues } from "@/hooks/use-distinct-values";

export const Route = createFileRoute("/_authenticated/clinic/rfq")({
  component: RFQPage,
});

type Clinic = { id: string; name: string };

function RFQPage() {
  const { user } = useAuth();
  const fnCreate = useServerFn(createRFQ);
  const fnList = useServerFn(listRFQs);
  const fnGet = useServerFn(getRFQ);
  const fnInvite = useServerFn(inviteSuppliers);
  const fnAward = useServerFn(awardQuote);
  const fnClose = useServerFn(closeRFQ);
  const fnSuppliers = useServerFn(listSuppliersForRFQ);

  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [clinicId, setClinicId] = useState("");
  const [rfqs, setRfqs] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [openNew, setOpenNew] = useState(false);
  const [openDetail, setOpenDetail] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);

  const [form, setForm] = useState({
    title: "",
    deadline: "",
    currency: "DZD",
    notes: "",
    items: [{ name: "", sku: "", quantity: 1, unit: "unit", notes: "" }],
    supplier_ids: [] as string[],
  });

  const { data: unitOptions = [] } = useDistinctValues(
    "clinic_inventory",
    "unit",
    { column: "clinic_id", value: clinicId },
    UNIT_DEFAULTS,
  );

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("clinic_members").select("clinic_id, clinics(id, name)").eq("user_id", user.id);
      const list = (data ?? []).map((m: any) => m.clinics).filter(Boolean);
      setClinics(list);
      if (list[0]) setClinicId(list[0].id);
      const sup = await fnSuppliers();
      setSuppliers(sup);
    })();
  }, [user]);

  const reload = async () => {
    if (!clinicId) return;
    setRfqs(await fnList({ data: { clinic_id: clinicId } }));
  };
  useEffect(() => { reload(); }, [clinicId]);

  const onSubmit = async () => {
    if (!clinicId || !form.title.trim()) return;
    try {
      await fnCreate({
        data: {
          clinic_id: clinicId,
          title: form.title,
          deadline: form.deadline || null,
          currency: form.currency,
          notes: form.notes || null,
          items: form.items.filter((i) => i.name.trim() && i.quantity > 0).map((i) => ({
            ...i,
            sku: i.sku || null,
            notes: i.notes || null,
          })),
          supplier_ids: form.supplier_ids,
        },
      });
      toast.success("RFQ créée");
      setOpenNew(false);
      setForm({ title: "", deadline: "", currency: "DZD", notes: "", items: [{ name: "", sku: "", quantity: 1, unit: "unit", notes: "" }], supplier_ids: [] });
      reload();
    } catch (e: any) { toast.error(e.message); }
  };

  const openRfq = async (id: string) => {
    setOpenDetail(id);
    setDetail(await fnGet({ data: { id } }));
  };

  return (
    <div className="container mx-auto p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Demandes de devis (RFQ)</h1>
          <p className="text-muted-foreground text-sm">Multi-fournisseurs · comparaison · attribution → bon de commande</p>
        </div>
        <div className="flex gap-2">
          <Select value={clinicId} onValueChange={setClinicId}>
            <SelectTrigger className="w-[220px]"><SelectValue placeholder="Clinique" /></SelectTrigger>
            <SelectContent>
              {clinics.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Dialog open={openNew} onOpenChange={setOpenNew}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" /> Nouvelle RFQ</Button></DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>Nouvelle demande de devis</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Titre</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Date limite</Label><Input type="datetime-local" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></div>
                  <div>
                    <Label>Devise</Label>
                    <SmartCombobox
                      value={form.currency}
                      onChange={(v) => setForm({ ...form, currency: v })}
                      options={CURRENCY_OPTIONS.map((c) => ({ value: c }))}
                      allowFreeText={false}
                    />
                  </div>
                </div>
                <div><Label>Notes</Label><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
                <div>
                  <Label>Articles demandés</Label>
                  {form.items.map((it, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 mt-2">
                      <Input className="col-span-4" placeholder="Nom" value={it.name} onChange={(e) => { const v=[...form.items]; v[idx].name=e.target.value; setForm({...form,items:v});}} />
                      <Input className="col-span-2" placeholder="SKU" value={it.sku} onChange={(e) => { const v=[...form.items]; v[idx].sku=e.target.value; setForm({...form,items:v});}} />
                      <Input className="col-span-2" type="number" min={1} value={it.quantity} onChange={(e) => { const v=[...form.items]; v[idx].quantity=Number(e.target.value); setForm({...form,items:v});}} />
                      <div className="col-span-2">
                        <SmartCombobox
                          value={it.unit}
                          onChange={(v) => { const arr=[...form.items]; arr[idx].unit=v; setForm({...form,items:arr}); }}
                          options={unitOptions.map((u) => ({ value: u }))}
                          placeholder="Unité"
                          searchPlaceholder="Unité..."
                          createLabel="Ajouter"
                        />
                      </div>
                      <Button className="col-span-2" variant="ghost" size="icon" onClick={() => { const v=form.items.filter((_,i)=>i!==idx); setForm({...form,items:v.length?v:[{name:"",sku:"",quantity:1,unit:"unit",notes:""}]});}}><Trash2 className="h-4 w-4"/></Button>
                    </div>
                  ))}
                  <Button variant="outline" size="sm" className="mt-2" onClick={() => setForm({ ...form, items: [...form.items, { name: "", sku: "", quantity: 1, unit: "unit", notes: "" }] })}><Plus className="h-4 w-4 mr-1"/>Ajouter</Button>
                </div>
                <div>
                  <Label>Fournisseurs invités</Label>
                  <div className="max-h-40 overflow-y-auto border rounded-md p-2 space-y-1">
                    {suppliers.map((s) => (
                      <label key={s.id} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={form.supplier_ids.includes(s.id)} onChange={(e) => {
                          setForm({ ...form, supplier_ids: e.target.checked ? [...form.supplier_ids, s.id] : form.supplier_ids.filter((x) => x !== s.id) });
                        }} />
                        {s.name} {s.email && <span className="text-muted-foreground">· {s.email}</span>}
                      </label>
                    ))}
                    {!suppliers.length && <p className="text-xs text-muted-foreground">Aucun fournisseur. Ajoutez-en depuis la page Fournisseurs.</p>}
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpenNew(false)}>Annuler</Button>
                <Button onClick={onSubmit}><Send className="h-4 w-4 mr-1" /> Créer{form.supplier_ids.length ? " & envoyer" : ""}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader><TableRow>
              <TableHead>N°</TableHead><TableHead>Titre</TableHead><TableHead>Statut</TableHead>
              <TableHead>Date limite</TableHead><TableHead>Devis reçus</TableHead><TableHead></TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {rfqs.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs">{r.rfq_number}</TableCell>
                  <TableCell>{r.title}</TableCell>
                  <TableCell><Badge variant={r.status === "awarded" ? "default" : r.status === "sent" ? "secondary" : "outline"}>{r.status}</Badge></TableCell>
                  <TableCell>{r.deadline ? new Date(r.deadline).toLocaleString() : "—"}</TableCell>
                  <TableCell>{r.rfq_quotes?.[0]?.count ?? 0}</TableCell>
                  <TableCell><Button variant="ghost" size="sm" onClick={() => openRfq(r.id)}>Ouvrir</Button></TableCell>
                </TableRow>
              ))}
              {!rfqs.length && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground p-4">Aucune RFQ</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!openDetail} onOpenChange={(o) => { if (!o) { setOpenDetail(null); setDetail(null); reload(); } }}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          {detail && <RFQDetail data={detail} onAward={async (qid) => { await fnAward({ data: { rfq_id: detail.rfq.id, quote_id: qid } }); toast.success("Devis retenu, bon de commande créé"); setDetail(await fnGet({ data: { id: detail.rfq.id } })); }} onClose={async () => { await fnClose({ data: { id: detail.rfq.id, status: "closed" } }); toast.success("Clôturée"); setOpenDetail(null); reload(); }} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RFQDetail({ data, onAward, onClose }: { data: any; onAward: (id: string) => void; onClose: () => void }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const sortedQuotes = useMemo(() => [...data.quotes].sort((a: any, b: any) => Number(a.total) - Number(b.total)), [data.quotes]);
  const bestId = sortedQuotes[0]?.id;
  const copyLink = (token: string) => {
    navigator.clipboard.writeText(`${origin}/rfq/${token}`);
    toast.success("Lien copié");
  };
  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>{data.rfq.rfq_number} — {data.rfq.title}</DialogTitle>
      </DialogHeader>
      <div className="flex items-center gap-2">
        <Badge>{data.rfq.status}</Badge>
        {data.rfq.deadline && <span className="text-sm text-muted-foreground">Limite: {new Date(data.rfq.deadline).toLocaleString()}</span>}
        <div className="ml-auto"><Button variant="outline" size="sm" onClick={onClose}><X className="h-4 w-4 mr-1"/>Clôturer</Button></div>
      </div>

      <div>
        <h3 className="font-semibold mb-2">Articles</h3>
        <Table><TableHeader><TableRow><TableHead>Article</TableHead><TableHead>SKU</TableHead><TableHead>Qté</TableHead><TableHead>Unité</TableHead></TableRow></TableHeader>
          <TableBody>{data.items.map((i: any) => <TableRow key={i.id}><TableCell>{i.name}</TableCell><TableCell>{i.sku ?? "—"}</TableCell><TableCell>{i.quantity}</TableCell><TableCell>{i.unit}</TableCell></TableRow>)}</TableBody>
        </Table>
      </div>

      <div>
        <h3 className="font-semibold mb-2">Fournisseurs invités</h3>
        <div className="space-y-1">
          {data.invitations.map((inv: any) => (
            <div key={inv.id} className="flex items-center gap-2 text-sm border rounded p-2">
              <span className="font-medium">{inv.suppliers?.name}</span>
              <Badge variant="outline">{inv.status}</Badge>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => copyLink(inv.access_token)}><Copy className="h-3 w-3 mr-1"/>Copier lien</Button>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="font-semibold mb-2">Devis reçus ({data.quotes.length})</h3>
        <Table><TableHeader><TableRow><TableHead>Fournisseur</TableHead><TableHead>Total</TableHead><TableHead>Délai</TableHead><TableHead>Validité</TableHead><TableHead>Statut</TableHead><TableHead></TableHead></TableRow></TableHeader>
          <TableBody>
            {sortedQuotes.map((q: any) => (
              <TableRow key={q.id} className={q.id === bestId ? "bg-primary/5" : ""}>
                <TableCell>{q.suppliers?.name} {q.id === bestId && <Badge className="ml-2">Meilleur</Badge>}</TableCell>
                <TableCell className="font-mono">{q.total} {q.currency}</TableCell>
                <TableCell>{q.delivery_days ?? "—"} j</TableCell>
                <TableCell>{q.valid_until ?? "—"}</TableCell>
                <TableCell><Badge variant={q.status === "awarded" ? "default" : "outline"}>{q.status}</Badge></TableCell>
                <TableCell>{q.status === "submitted" && data.rfq.status !== "awarded" && <Button size="sm" onClick={() => onAward(q.id)}><Award className="h-4 w-4 mr-1"/>Attribuer</Button>}</TableCell>
              </TableRow>
            ))}
            {!data.quotes.length && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground p-4">Aucun devis reçu</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
