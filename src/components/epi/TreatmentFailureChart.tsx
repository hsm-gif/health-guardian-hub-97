import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import { useI18n } from "@/lib/i18n";

export function TreatmentFailureChart({ rows }: { rows: any[] }) {
  const { t } = useI18n();
  const data = (rows ?? []).slice(0, 8).map((r) => ({
    name: r.disease_name,
    failure: Number(r.failure_pct ?? 0),
    cases: Number(r.total_cases),
    recurrent: Number(r.recurrent_cases),
  }));

  if (data.length === 0) {
    return (
      <div className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">
        {t("epi_not_enough_data")}
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} layout="vertical" margin={{ left: 90 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
        <XAxis type="number" unit="%" stroke="hsl(var(--muted-foreground))" fontSize={12} />
        <YAxis
          dataKey="name"
          type="category"
          stroke="hsl(var(--muted-foreground))"
          fontSize={11}
          width={90}
        />
        <Tooltip
          contentStyle={{
            background: "hsl(var(--popover))",
            border: "1px solid hsl(var(--border))",
            borderRadius: 8,
            fontSize: 12,
          }}
          formatter={(v: any, _n, p: any) => [
            `${v}% (${p.payload.recurrent}/${p.payload.cases})`,
            "Rechute < 14 j",
          ]}
        />
        <Bar dataKey="failure" radius={[0, 4, 4, 0]}>
          {data.map((d, i) => (
            <Cell
              key={i}
              fill={d.failure >= 25 ? "hsl(var(--destructive))" : "hsl(var(--primary))"}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
