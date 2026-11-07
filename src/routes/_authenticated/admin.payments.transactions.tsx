import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { listPaymentTransactions } from "@/lib/payments.functions";
import { useI18n } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";
import { formatCurrency, formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/payments/transactions")({
  component: TransactionsPage,
});

function TransactionsPage() {
  const { t, lang } = useI18n();
  const list = useServerFn(listPaymentTransactions);
  const { data, isLoading } = useQuery({
    queryKey: ["payment-transactions"],
    queryFn: () => list({ data: { limit: 200 } }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button asChild size="sm" variant="ghost">
          <Link to="/admin/payments" aria-label={t("nav_back")}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">{t("tx_title")}</h1>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("tx_last_200")}</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p>{t("loading")}</p>
          ) : (data?.transactions ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("tx_none")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("date")}</TableHead>
                  <TableHead>{t("tx_provider")}</TableHead>
                  <TableHead>{t("amount")}</TableHead>
                  <TableHead>{t("tx_status")}</TableHead>
                  <TableHead>{t("tx_ref")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.transactions ?? []).map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="text-xs">{formatDateTime(tx.created_at, lang)}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{tx.provider_code}</Badge>
                    </TableCell>
                    <TableCell className="font-mono">
                      {formatCurrency(tx.amount_cents / 100, tx.currency, lang)}
                    </TableCell>
                    <TableCell>
                      <Badge>{statusLabel(t, tx.status)}</Badge>
                    </TableCell>
                    <TableCell className="text-xs font-mono">{tx.provider_txn_id ?? "—"}</TableCell>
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
