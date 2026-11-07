import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PatientPicker } from "@/components/patients/PatientPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Loader2,
  Plus,
  Trash2,
  TrendingUp,
  TrendingDown,
  Users,
  DollarSign,
  Wallet,
  ReceiptText,
} from "lucide-react";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  BarChart,
  Bar,
} from "recharts";
import { useI18n, fmt as fmtText, errorText } from "@/lib/i18n";
import { codeLabel } from "@/lib/status-labels";

export const Route = createFileRoute("/_authenticated/clinic/analytics")({
  component: ClinicAnalyticsPage,
});

type Clinic = { id: string; slug: string; name: string };

type Revenue = {
  id: string;
  clinic_id: string;
  category: string;
  label: string;
  amount: number;
  currency: string;
  revenue_date: string;
  payment_method: string;
  patient_name: string | null;
  reference: string | null;
  notes: string | null;
};

type Expense = {
  id: string;
  clinic_id: string;
  category: string;
  label: string;
  amount: number;
  currency: string;
  expense_date: string;
  payment_method: string;
  supplier_name: string | null;
  reference: string | null;
  notes: string | null;
};

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

const fmt = (n: number) => new Intl.NumberFormat("fr-DZ").format(Math.round(n));

function ClinicAnalyticsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [clinicId, setClinicId] = useState<string>("");
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(today());
  const [loading, setLoading] = useState(false);
  const qcAnalytics = useQueryClient();
  const { data: supplierList = [] } = useQuery({
    queryKey: ["suppliers-picker"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("suppliers")
        .select("id, name, city")
        .eq("active", true)
        .order("name");
      if (error) throw error;
      return (data ?? []) as { id: string; name: string; city: string | null }[];
    },
  });
  const [revenues, setRevenues] = useState<Revenue[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [patientsCount, setPatientsCount] = useState(0);
  const [revOpen, setRevOpen] = useState(false);
  const [expOpen, setExpOpen] = useState(false);
  const [revForm, setRevForm] = useState<Partial<Revenue>>({
    category: "consultation",
    label: "",
    amount: 0,
    currency: "DZD",
    revenue_date: today(),
    payment_method: "cash",
  });
  const [expForm, setExpForm] = useState<Partial<Expense>>({
    category: "supply",
    label: "",
    amount: 0,
    currency: "DZD",
    expense_date: today(),
    payment_method: "cash",
  });

  // Load clinics where current user has access
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: owned } = await supabase
        .from("clinics")
        .select("id, slug, name")
        .eq("owner_id", user.id);
      const { data: memberOf } = await supabase
        .from("clinic_members")
        .select("clinic_id, clinics(id, slug, name)")
        .eq("user_id", user.id);
      const map = new Map<string, Clinic>();
      (owned || []).forEach((c) => map.set(c.id, c));
      (memberOf || []).forEach((m) => {
        if (m.clinics) map.set(m.clinics.id, m.clinics);
      });
      const list = Array.from(map.values());
      setClinics(list);
      if (list.length && !clinicId) setClinicId(list[0].id);
    })();
  }, [user]);

  const loadData = async () => {
    if (!clinicId) return;
    setLoading(true);
    try {
      const [rRes, eRes, pRes] = await Promise.all([
        supabase
          .from("clinic_revenues")
          .select("*")
          .eq("clinic_id", clinicId)
          .gte("revenue_date", from)
          .lte("revenue_date", to)
          .order("revenue_date", { ascending: false }),
        supabase
          .from("clinic_expenses")
          .select("*")
          .eq("clinic_id", clinicId)
          .gte("expense_date", from)
          .lte("expense_date", to)
          .order("expense_date", { ascending: false }),
        supabase
          .from("waiting_room_queue")
          .select("id", { count: "exact", head: true })
          .eq("clinic_id", clinicId)
          .gte("ticket_date", from)
          .lte("ticket_date", to)
          .in("status", ["done", "serving"]),
      ]);
      if (rRes.error) throw rRes.error;
      if (eRes.error) throw eRes.error;
      setRevenues(rRes.data as Revenue[]);
      setExpenses(eRes.data as Expense[]);
      setPatientsCount(pRes.count ?? 0);
    } catch (e) {
      toast.error(errorText(e, t, "ca_load_error"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(); /* eslint-disable-next-line */
  }, [clinicId, from, to]);

  const stats = useMemo(() => {
    const totalRevenue = revenues.reduce((s, r) => s + Number(r.amount || 0), 0);
    const totalExpense = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const profit = totalRevenue - totalExpense;
    const margin = totalRevenue > 0 ? (profit / totalRevenue) * 100 : 0;
    return { totalRevenue, totalExpense, profit, margin };
  }, [revenues, expenses]);

  const chartData = useMemo(() => {
    const map = new Map<string, { date: string; revenue: number; expense: number }>();
    const start = new Date(from);
    const end = new Date(to);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const k = d.toISOString().slice(0, 10);
      map.set(k, { date: k, revenue: 0, expense: 0 });
    }
    revenues.forEach((r) => {
      const cur = map.get(r.revenue_date);
      if (cur) cur.revenue += Number(r.amount || 0);
    });
    expenses.forEach((e) => {
      const cur = map.get(e.expense_date);
      if (cur) cur.expense += Number(e.amount || 0);
    });
    return Array.from(map.values());
  }, [revenues, expenses, from, to]);

  const categoryData = useMemo(() => {
    const m = new Map<string, number>();
    expenses.forEach((e) => {
      m.set(e.category, (m.get(e.category) || 0) + Number(e.amount || 0));
    });
    return Array.from(m.entries()).map(([category, amount]) => ({ category, amount }));
  }, [expenses]);

  const saveRevenue = async () => {
    if (!clinicId || !user) return;
    if (!revForm.label || !revForm.amount) {
      toast.error(t("ca_label_amount_required"));
      return;
    }
    const { error } = await supabase.from("clinic_revenues").insert({
      clinic_id: clinicId,
      category: revForm.category || "consultation",
      label: revForm.label,
      amount: Number(revForm.amount),
      currency: revForm.currency || "DZD",
      revenue_date: revForm.revenue_date || today(),
      payment_method: revForm.payment_method || "cash",
      patient_name: revForm.patient_name || null,
      reference: revForm.reference || null,
      notes: revForm.notes || null,
      created_by: user.id,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("ca_revenue_added"));
    setRevOpen(false);
    setRevForm({
      category: "consultation",
      label: "",
      amount: 0,
      currency: "DZD",
      revenue_date: today(),
      payment_method: "cash",
    });
    loadData();
  };

  const saveExpense = async () => {
    if (!clinicId || !user) return;
    if (!expForm.label || !expForm.amount) {
      toast.error(t("ca_label_amount_required"));
      return;
    }
    const { error } = await supabase.from("clinic_expenses").insert({
      clinic_id: clinicId,
      category: expForm.category || "supply",
      label: expForm.label,
      amount: Number(expForm.amount),
      currency: expForm.currency || "DZD",
      expense_date: expForm.expense_date || today(),
      payment_method: expForm.payment_method || "cash",
      supplier_name: expForm.supplier_name || null,
      reference: expForm.reference || null,
      notes: expForm.notes || null,
      created_by: user.id,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("ca_expense_added"));
    setExpOpen(false);
    setExpForm({
      category: "supply",
      label: "",
      amount: 0,
      currency: "DZD",
      expense_date: today(),
      payment_method: "cash",
    });
    loadData();
  };

  const deleteRevenue = async (id: string) => {
    if (!confirm(t("ca_confirm_delete_revenue"))) return;
    const { error } = await supabase.from("clinic_revenues").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    loadData();
  };

  const deleteExpense = async (id: string) => {
    if (!confirm(t("ca_confirm_delete_expense"))) return;
    const { error } = await supabase.from("clinic_expenses").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    loadData();
  };

  if (!clinics.length) {
    return (
      <div className="container mx-auto px-4 py-10">
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            {t("ca_no_clinic")}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto space-y-6 px-4 py-6">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <Label className="text-xs">{t("common_clinic")}</Label>
          <Select value={clinicId} onValueChange={setClinicId}>
            <SelectTrigger aria-label={t("common_clinic")} className="w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {clinics.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">{t("common_from")}</Label>
          <Input
            aria-label={t("common_from")}
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div>
          <Label className="text-xs">{t("common_to")}</Label>
          <Input
            aria-label={t("common_to")}
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
        <Button variant="outline" onClick={loadData} disabled={loading}>
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("common_refresh")}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t("ca_revenues")}</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-success">{fmt(stats.totalRevenue)} DZD</div>
            <p className="text-xs text-muted-foreground">
              {revenues.length} {t("ca_entries")}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t("ca_expenses")}</CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">{fmt(stats.totalExpense)} DZD</div>
            <p className="text-xs text-muted-foreground">
              {expenses.length} {t("ca_entries")}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t("ca_net_profit")}</CardTitle>
            {stats.profit >= 0 ? (
              <TrendingUp className="h-4 w-4 text-success" />
            ) : (
              <TrendingDown className="h-4 w-4 text-destructive" />
            )}
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold ${stats.profit >= 0 ? "text-success" : "text-destructive"}`}
            >
              {fmt(stats.profit)} DZD
            </div>
            <p className="text-xs text-muted-foreground">
              {fmtText(t("clinic_margin_pct"), { pct: stats.margin.toFixed(1) })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t("ca_patients_served")}</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{patientsCount}</div>
            <p className="text-xs text-muted-foreground">{t("ca_selected_period")}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("ca_trend")}</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  name={t("ca_revenues")}
                  stroke="hsl(142 76% 36%)"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="expense"
                  name={t("ca_expenses")}
                  stroke="hsl(0 84% 60%)"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("ca_expenses_by_category")}</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(c) => codeLabel(t, "ca_cat_", String(c))}
                />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="amount" name={t("amount")} fill="hsl(var(--primary))" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="revenues">
        <TabsList>
          <TabsTrigger value="revenues">
            <ReceiptText className="me-2 h-4 w-4" /> {t("ca_revenues")}
          </TabsTrigger>
          <TabsTrigger value="expenses">
            <Wallet className="me-2 h-4 w-4" /> {t("ca_expenses")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="revenues">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">{t("ca_revenues")}</CardTitle>
              <Dialog open={revOpen} onOpenChange={setRevOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="me-1 h-4 w-4" /> {t("common_add")}
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{t("ca_new_revenue")}</DialogTitle>
                  </DialogHeader>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <Label>{t("common_label_required")}</Label>
                      <Input
                        aria-label={t("common_label_required")}
                        value={revForm.label || ""}
                        onChange={(e) => setRevForm({ ...revForm, label: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>{t("category")}</Label>
                      <Select
                        value={revForm.category}
                        onValueChange={(v) => setRevForm({ ...revForm, category: v })}
                      >
                        <SelectTrigger aria-label={t("category")}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="consultation">{t("ca_cat_consultation")}</SelectItem>
                          <SelectItem value="procedure">{t("ca_cat_procedure")}</SelectItem>
                          <SelectItem value="sale">{t("ca_cat_sale")}</SelectItem>
                          <SelectItem value="other">{t("other")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>{t("ca_amount_dzd")}</Label>
                      <Input
                        aria-label={t("ca_amount_dzd")}
                        type="number"
                        value={revForm.amount || 0}
                        onChange={(e) => setRevForm({ ...revForm, amount: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <Label>{t("date")}</Label>
                      <Input
                        aria-label={t("date")}
                        type="date"
                        value={revForm.revenue_date || today()}
                        onChange={(e) => setRevForm({ ...revForm, revenue_date: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>{t("common_mode")}</Label>
                      <Select
                        value={revForm.payment_method}
                        onValueChange={(v) => setRevForm({ ...revForm, payment_method: v })}
                      >
                        <SelectTrigger aria-label={t("common_mode")}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="cash">{t("ca_pm_cash")}</SelectItem>
                          <SelectItem value="card">{t("ca_pm_card")}</SelectItem>
                          <SelectItem value="transfer">{t("ca_pm_transfer")}</SelectItem>
                          <SelectItem value="check">{t("ca_pm_check")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="sm:col-span-2">
                      <Label>{t("dash_patient")}</Label>
                      {user ? (
                        <PatientPicker
                          doctorId={user.id}
                          value={{ name: revForm.patient_name || "" }}
                          onChange={(v) => setRevForm({ ...revForm, patient_name: v.name })}
                          allowFreeText
                        />
                      ) : (
                        <Input
                          aria-label={t("dash_patient")}
                          value={revForm.patient_name || ""}
                          onChange={(e) => setRevForm({ ...revForm, patient_name: e.target.value })}
                        />
                      )}
                    </div>
                    <div className="sm:col-span-2">
                      <Label>{t("notes")}</Label>
                      <Textarea
                        aria-label={t("notes")}
                        value={revForm.notes || ""}
                        onChange={(e) => setRevForm({ ...revForm, notes: e.target.value })}
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setRevOpen(false)}>
                      {t("cancel")}
                    </Button>
                    <Button onClick={saveRevenue}>{t("save")}</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("date")}</TableHead>
                    <TableHead>{t("category")}</TableHead>
                    <TableHead>{t("common_label")}</TableHead>
                    <TableHead>{t("dash_patient")}</TableHead>
                    <TableHead>{t("common_mode")}</TableHead>
                    <TableHead className="text-end">{t("amount")}</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {revenues.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        {t("ca_no_revenue")}
                      </TableCell>
                    </TableRow>
                  )}
                  {revenues.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{r.revenue_date}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{codeLabel(t, "ca_cat_", r.category)}</Badge>
                      </TableCell>
                      <TableCell>{r.label}</TableCell>
                      <TableCell>{r.patient_name || "—"}</TableCell>
                      <TableCell>{codeLabel(t, "ca_pm_", r.payment_method)}</TableCell>
                      <TableCell className="text-end font-medium text-success">
                        {fmt(Number(r.amount))} {r.currency}
                      </TableCell>
                      <TableCell>
                        <Button
                          aria-label={t("delete")}
                          size="icon"
                          variant="ghost"
                          onClick={() => deleteRevenue(r.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="expenses">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">{t("ca_expenses")}</CardTitle>
              <Dialog open={expOpen} onOpenChange={setExpOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="me-1 h-4 w-4" /> {t("common_add")}
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{t("ca_new_expense")}</DialogTitle>
                  </DialogHeader>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <Label>{t("common_label_required")}</Label>
                      <Input
                        aria-label={t("common_label_required")}
                        value={expForm.label || ""}
                        onChange={(e) => setExpForm({ ...expForm, label: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>{t("category")}</Label>
                      <Select
                        value={expForm.category}
                        onValueChange={(v) => setExpForm({ ...expForm, category: v })}
                      >
                        <SelectTrigger aria-label={t("category")}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="supply">{t("ca_cat_supply")}</SelectItem>
                          <SelectItem value="rent">{t("ca_cat_rent")}</SelectItem>
                          <SelectItem value="salary">{t("ca_cat_salary")}</SelectItem>
                          <SelectItem value="utilities">{t("ca_cat_utilities")}</SelectItem>
                          <SelectItem value="equipment">{t("ca_cat_equipment")}</SelectItem>
                          <SelectItem value="marketing">{t("ca_cat_marketing")}</SelectItem>
                          <SelectItem value="tax">{t("ca_cat_tax")}</SelectItem>
                          <SelectItem value="other">{t("other")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>{t("ca_amount_dzd")}</Label>
                      <Input
                        aria-label={t("ca_amount_dzd")}
                        type="number"
                        value={expForm.amount || 0}
                        onChange={(e) => setExpForm({ ...expForm, amount: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <Label>{t("date")}</Label>
                      <Input
                        aria-label={t("date")}
                        type="date"
                        value={expForm.expense_date || today()}
                        onChange={(e) => setExpForm({ ...expForm, expense_date: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>{t("common_mode")}</Label>
                      <Select
                        value={expForm.payment_method}
                        onValueChange={(v) => setExpForm({ ...expForm, payment_method: v })}
                      >
                        <SelectTrigger aria-label={t("common_mode")}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="cash">{t("ca_pm_cash")}</SelectItem>
                          <SelectItem value="card">{t("ca_pm_card")}</SelectItem>
                          <SelectItem value="transfer">{t("ca_pm_transfer")}</SelectItem>
                          <SelectItem value="check">{t("ca_pm_check")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="sm:col-span-2">
                      <Label>{t("supplier")}</Label>
                      <SmartCombobox
                        value={expForm.supplier_name || ""}
                        onChange={(v) => setExpForm({ ...expForm, supplier_name: v })}
                        options={supplierList.map((s) => ({
                          value: s.name,
                          hint: s.city ?? undefined,
                        }))}
                        placeholder={t("ca_supplier_placeholder")}
                        searchPlaceholder={t("ca_supplier_search")}
                        createLabel={t("ca_supplier_create")}
                        onCreate={async (name) => {
                          const { error } = await supabase.from("suppliers").insert({
                            name,
                            active: true,
                            owner_id: user?.id ?? null,
                          });
                          if (error) {
                            toast.error(error.message);
                            return;
                          }
                          toast.success(t("ca_supplier_added"));
                          qcAnalytics.invalidateQueries({ queryKey: ["suppliers-picker"] });
                        }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Label>{t("common_reference")}</Label>
                      <Input
                        aria-label={t("common_reference")}
                        value={expForm.reference || ""}
                        onChange={(e) => setExpForm({ ...expForm, reference: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Label>{t("notes")}</Label>
                      <Textarea
                        aria-label={t("notes")}
                        value={expForm.notes || ""}
                        onChange={(e) => setExpForm({ ...expForm, notes: e.target.value })}
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setExpOpen(false)}>
                      {t("cancel")}
                    </Button>
                    <Button onClick={saveExpense}>{t("save")}</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("date")}</TableHead>
                    <TableHead>{t("category")}</TableHead>
                    <TableHead>{t("common_label")}</TableHead>
                    <TableHead>{t("supplier")}</TableHead>
                    <TableHead>{t("common_mode")}</TableHead>
                    <TableHead className="text-end">{t("amount")}</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expenses.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        {t("ca_no_expense")}
                      </TableCell>
                    </TableRow>
                  )}
                  {expenses.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell>{e.expense_date}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{codeLabel(t, "ca_cat_", e.category)}</Badge>
                      </TableCell>
                      <TableCell>{e.label}</TableCell>
                      <TableCell>{e.supplier_name || "—"}</TableCell>
                      <TableCell>{codeLabel(t, "ca_pm_", e.payment_method)}</TableCell>
                      <TableCell className="text-end font-medium text-destructive">
                        {fmt(Number(e.amount))} {e.currency}
                      </TableCell>
                      <TableCell>
                        <Button
                          aria-label={t("delete")}
                          size="icon"
                          variant="ghost"
                          onClick={() => deleteExpense(e.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
