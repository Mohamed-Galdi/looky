"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface ApplicationsByPlatformPoint {
  platform: string;
  count: number;
}

export function ApplicationsByPlatformChart({ data }: { data: ApplicationsByPlatformPoint[] }) {
  const isEmpty = data.length === 0;

  if (isEmpty) {
    return (
      <div className="flex h-[260px] items-center justify-center text-sm text-muted-foreground">
        No applications yet
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey="platform"
          width={80}
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 12 }}
        />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.4 }}
          contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }}
          formatter={(value) => [value, "applications"]}
        />
        <Bar dataKey="count" fill="var(--chart-2)" radius={[0, 4, 4, 0]} barSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}
