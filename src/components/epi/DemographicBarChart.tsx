import { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";

const BUCKETS = ["0-9", "10-18", "19-39", "40-64", "65+"];

export function DemographicBarChart({ rows }: { rows: any[] }) {
  const data = useMemo(() => {
    const map = new Map<string, { age: string; male: number; female: number; unknown: number }>();
    for (const b of BUCKETS) map.set(b, { age: b, male: 0, female: 0, unknown: 0 });
    for (const r of rows ?? []) {
      const bucket = map.get(r.age_bucket);
      if (!bucket) continue;
      const sex = r.sex === "male" ? "male" : r.sex === "female" ? "female" : "unknown";
      bucket[sex] += Number(r.case_count);
    }
    return Array.from(map.values());
  }, [rows]);

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
        <XAxis dataKey="age" stroke="hsl(var(--muted-foreground))" fontSize={12} />
        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
        <Tooltip
          contentStyle={{
            background: "hsl(var(--popover))",
            border: "1px solid hsl(var(--border))",
            borderRadius: 8,
            fontSize: 12,
          }}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="male" fill="hsl(var(--primary))" name="Hommes" radius={[4, 4, 0, 0]} />
        <Bar dataKey="female" fill="hsl(var(--accent))" name="Femmes" radius={[4, 4, 0, 0]} />
        <Bar
          dataKey="unknown"
          fill="hsl(var(--muted-foreground))"
          name="N/A"
          radius={[4, 4, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
