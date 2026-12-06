// SPDX-License-Identifier: AGPL-3.0-only
// Gráficos da tela Admin (Recharts). Regras (skill de dataviz): barras finas com ponta de 4 px,
// grade discreta, um eixo só, tooltip em tudo, legenda com 2+ séries, texto na cor de texto.
// Cores: uma série = primária do tema; várias = as 3 primeiras categóricas validadas no fundo escuro.

import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dayLabel, type Day, type Margin, type ReleaseDownloads } from "@/lib/adminMetrics";

/** Categóricas (validadas: ΔE CVD ≥ 9,4 e normal ≥ 26 no fundo #0b0b0b). */
export const SERIES = ["#3987e5", "#199e70", "#d95926"] as const;
const PRIMARY = "var(--primary)";

const axis = { stroke: "var(--muted-foreground)", fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltip = {
  contentStyle: { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--foreground)", fontSize: 12 },
  labelStyle: { color: "var(--muted-foreground)" },
  cursor: { fill: "color-mix(in oklch, var(--foreground) 6%, transparent)" },
};

export function ChartCard({ title, hint, children, className }: { title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`space-y-3 rounded-2xl border border-border bg-card p-5 shadow-soft ${className ?? ""}`}>
      <div>
        <h3 className="font-semibold">{title}</h3>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function EmptyChart({ text = "Sem dados ainda." }: { text?: string }) {
  return <p className="grid h-40 place-items-center text-sm text-muted-foreground">{text}</p>;
}

/** Cadastros e testes grátis por dia (duas séries, barras lado a lado, com legenda). */
export function SignupsChart({ dias }: { dias: Day[] }) {
  if (!dias.some((d) => d.cadastros || d.testes)) return <EmptyChart text="Nenhum cadastro no período." />;
  const data = dias.map((d) => ({ dia: dayLabel(d.dia), Cadastros: d.cadastros, "Testes ativados": d.testes }));
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} barGap={2} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} vertical={false} />
        <XAxis dataKey="dia" interval="preserveStartEnd" minTickGap={16} {...axis} />
        <YAxis allowDecimals={false} width={40} {...axis} />
        <Tooltip {...tooltip} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--muted-foreground)" }} />
        <Bar dataKey="Cadastros" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={14} />
        <Bar dataKey="Testes ativados" fill={SERIES[1]} radius={[4, 4, 0, 0]} maxBarSize={14} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Uma medida por dia (moedas, custo, pedidos): uma série, cor primária. */
/** `unit`: prefixo só da tooltip (o eixo leva o número puro; a unidade vai no subtítulo do cartão). */
export function DailyChart({ dias, field, label, format, unit = "" }: { dias: Day[]; field: "moedas" | "custo_usd" | "pedidos"; label: string; format?: (v: number) => string; unit?: string }) {
  if (!dias.some((d) => d[field])) return <EmptyChart text="Nada no período." />;
  const data = dias.map((d) => ({ dia: dayLabel(d.dia), v: Number(d[field]) }));
  const fmt = format ?? ((v: number) => v.toLocaleString("pt-BR"));
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} vertical={false} />
        <XAxis dataKey="dia" interval="preserveStartEnd" minTickGap={16} {...axis} />
        <YAxis width={60} tickFormatter={fmt} {...axis} />
        <Tooltip {...tooltip} formatter={(v) => [unit + fmt(Number(v)), label]} />
        <Bar dataKey="v" name={label} fill={PRIMARY} radius={[4, 4, 0, 0]} maxBarSize={14} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Ranking horizontal (tarefa, modelo, motivo, release): uma série, ordenada do maior. */
export function RankChart({ data, label, names = {} }: { data: Record<string, number | null>; label: string; names?: Record<string, string> }) {
  const rows = Object.entries(data)
    .map(([k, v]) => ({ name: names[k] ?? k, v: Number(v ?? 0) }))
    .filter((r) => r.v > 0)
    .sort((a, b) => b.v - a.v);
  if (rows.length === 0) return <EmptyChart />;
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, rows.length * 34 + 16)}>
      <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 40, left: 8, bottom: 0 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" width={150} {...axis} tick={{ fill: "var(--foreground)", fontSize: 12 }} />
        <Tooltip {...tooltip} formatter={(v) => [Number(v).toLocaleString("pt-BR"), label]} />
        <Bar
          dataKey="v"
          name={label}
          fill={PRIMARY}
          radius={[0, 4, 4, 0]}
          maxBarSize={16}
          label={{ position: "right", fill: "var(--muted-foreground)", fontSize: 11, formatter: (v: unknown) => Number(v).toLocaleString("pt-BR") }}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Margem do P90 por plano contra o limite (linha tracejada). Acima do limite: cor de alerta + rótulo. */
export function MarginChart({ data, limit, names }: { data: Record<string, Margin>; limit: number; names: Record<string, string> }) {
  // só os planos à venda (`names`); os que saíram de venda não têm mais o que medir
  const rows = Object.entries(data)
    .filter(([k]) => k in names)
    .map(([k, m]) => ({ name: names[k], v: Math.round(m.margem * 1000) / 10, over: m.margem > limit }));
  if (rows.length === 0) return <EmptyChart text="Sem planos com uso." />;
  const max = Math.max(limit * 100 * 1.6, ...rows.map((r) => r.v));
  return (
    <ResponsiveContainer width="100%" height={rows.length * 40 + 60}>
      <BarChart data={rows} layout="vertical" margin={{ top: 26, right: 48, left: 8, bottom: 8 }}>
        <XAxis type="number" domain={[0, Math.ceil(max)]} unit="%" {...axis} />
        <YAxis type="category" dataKey="name" width={130} {...axis} tick={{ fill: "var(--foreground)", fontSize: 12 }} />
        <Tooltip {...tooltip} formatter={(v) => [`${v}% do líquido do plano`, "Custo P90"]} />
        <ReferenceLine x={limit * 100} stroke="var(--muted-foreground)" strokeDasharray="4 4" label={{ value: `limite ${Math.round(limit * 100)}%`, position: "top", offset: 10, fill: "var(--muted-foreground)", fontSize: 11 }} />
        <Bar dataKey="v" radius={[0, 4, 4, 0]} maxBarSize={16} label={{ position: "right", fill: "var(--foreground)", fontSize: 11, formatter: (v: unknown) => `${v}%` }}>
          {rows.map((r) => (
            <Cell key={r.name} fill={r.over ? "var(--destructive)" : PRIMARY} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Downloads do instalador por release (mais antiga à esquerda). */
export function DownloadsChart({ rows }: { rows: ReleaseDownloads[] }) {
  if (rows.length === 0) return <EmptyChart text="Nenhuma release encontrada." />;
  const data = [...rows].reverse().map((r) => ({ tag: r.tag, v: r.downloads, beta: r.prerelease }));
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 16, right: 4, left: -16, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} vertical={false} />
        <XAxis dataKey="tag" {...axis} />
        <YAxis allowDecimals={false} width={40} {...axis} />
        <Tooltip {...tooltip} formatter={(v) => [Number(v).toLocaleString("pt-BR"), "Downloads"]} />
        <Bar dataKey="v" radius={[4, 4, 0, 0]} maxBarSize={28} label={{ position: "top", fill: "var(--muted-foreground)", fontSize: 11 }}>
          {data.map((d) => (
            <Cell key={d.tag} fill={d.beta ? SERIES[1] : PRIMARY} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
