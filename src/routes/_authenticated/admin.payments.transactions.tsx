import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { listPaymentTransactions } from "@/lib/payments.functions";

export const Route = createFileRoute("/_authenticated/admin/payments/transactions")({
  component: TransactionsPage,
});

function TransactionsPage() {
  const list = useServerFn(listPaymentTransactions);
  const { data, isLoading } = useQuery({
    queryKey: ["payment-transactions"],
    queryFn: () => list({ data: { limit: 200 } }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button asChild size="sm" variant="ghost">
          <Link to="/admin/payments"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <h1 className="text-2xl font-bold">Journal des transactions</h1>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">200 dernières transactions</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <p>Chargement…</p>
          ) : (data?.transactions ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune transaction pour le moment.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead>Montant</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Réf.</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.transactions ?? []).map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-xs">{new Date(t.created_at).toLocaleString()}</TableCell>
                    <TableCell><Badge variant="outline">{t.provider_code}</Badge></TableCell>
                    <TableCell className="font-mono">{(t.amount_cents / 100).toLocaleString()} {t.currency}</TableCell>
                    <TableCell><Badge>{t.status}</Badge></TableCell>
                    <TableCell className="text-xs font-mono">{t.provider_txn_id ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
