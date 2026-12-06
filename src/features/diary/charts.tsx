import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Dashboard_Serialize as Dashboard } from "@/lib/bindings";
import { isoDay, lastDays, shortDay } from "@/lib/dates";
import { accFill, hours } from "@/lib/format";
import { QUICK_LOG_SHORTCUT } from "@/lib/rules";
import { Empty, Panel } from "./widgets";

const tooltipStyle = {
  contentStyle: { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 6, color: "var(--foreground)" },
  cursor: { fill: "var(--secondary)" },
};
const axis = { stroke: "var(--muted-foreground)", fontSize: 12 };
const num = (v: unknown) => Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 });

export function AccuracyWidget({ d }: { d: Dashboard }) {
  // pior primeiro (é onde agir); cor = faixa de acerto (a mesma do Desempenho), não a cor da matéria
  const data = d.accuracy
    .filter((s) => s.total > 0)
    .map((s) => ({ name: s.name, pct: Math.round((100 * s.correct) / s.total), total: s.total }))
    .sort((a, b) => a.pct - b.pct);
  return (
    <Panel title="% de acerto (30 dias)">
      {data.length === 0 ? (
        <Empty>Lance questões com {QUICK_LOG_SHORTCUT} para ver seu acerto.</Empty>
      ) : (
        <ResponsiveContainer width="100%" height={Math.max(90, data.length * 34 + 30)}>
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 64 }}>
            <XAxis type="number" domain={[0, 100]} unit="%" ticks={[0, 50, 100]} {...axis} />
            <YAxis type="category" dataKey="name" width={130} {...axis} fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v, _n, p) => [`${v}% de ${p.payload.total} questões`, "Acerto"]} />
            <Bar dataKey="pct" radius={[0, 3, 3, 0]} maxBarSize={18}>
              {data.map((s) => (
                <Cell key={s.name} fill={accFill(s.pct / 100)} />
              ))}
              <LabelList dataKey="pct" position="right" fill="var(--foreground)" fontSize={12} formatter={(v: unknown) => `${v}%`} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </Panel>
  );
}

export function HoursWidget({ d }: { d: Dashboard }) {
  const data = lastDays(7).map((day) => {
    const iso = isoDay(day);
    const min = (kind: string) => d.week_hours.find((h) => h.day === iso && h.kind === kind)?.minutes ?? 0;
    return { day: shortDay(day), estudo: +(min("estudo") / 60).toFixed(1), trabalho: +(min("trabalho") / 60).toFixed(1) };
  });
  const total = (k: "estudo" | "trabalho") => hours(data.reduce((acc, x) => acc + x[k], 0));
  return (
    <Panel title="Estudo × trabalho">
      <p className="text-sm text-muted-foreground">
        Semana: <b className="text-accent">{total("estudo")}h</b> de estudo · <b className="text-foreground">{total("trabalho")}h</b>{" "}
        de trabalho
      </p>
      <ResponsiveContainer width="100%" height={170}>
        <BarChart data={data}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="day" interval="preserveStartEnd" minTickGap={8} {...axis} />
          <YAxis unit="h" width={36} {...axis} />
          {/* sem legenda: a frase acima já diz qual cor é qual; trabalho é contexto (cinza), estudo é o dado */}
          <Tooltip {...tooltipStyle} formatter={(v, n) => [`${num(v)} h`, n]} />
          <Bar dataKey="estudo" name="Estudo" fill="var(--accent)" radius={[3, 3, 0, 0]} maxBarSize={18} />
          <Bar dataKey="trabalho" name="Trabalho" fill="var(--muted-foreground)" fillOpacity={0.55} radius={[3, 3, 0, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </Panel>
  );
}

export function QuestionsWidget({ d }: { d: Dashboard }) {
  const data = lastDays(30).map((day) => ({
    day: `${day.getDate()}/${day.getMonth() + 1}`,
    questoes: d.activity.find((a) => a.day === isoDay(day))?.questions ?? 0,
  }));
  return (
    <Panel title="Questões por dia">
      <ResponsiveContainer width="100%" height={170}>
        <BarChart data={data}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="day" interval="preserveStartEnd" minTickGap={16} {...axis} />
          <YAxis width={28} allowDecimals={false} {...axis} />
          <Tooltip {...tooltipStyle} />
          <Bar dataKey="questoes" name="Questões" fill="var(--primary)" radius={[2, 2, 0, 0]} maxBarSize={14} />
        </BarChart>
      </ResponsiveContainer>
    </Panel>
  );
}
