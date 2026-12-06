// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, ChartNoAxesCombined, Coins, Download, Loader2, Megaphone, RefreshCw, TriangleAlert, Users, Wallet, Wand2 } from "lucide-react";
import { SectionTabs } from "@/components/SectionTabs";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import {
  adminAlerts,
  brl,
  deltaLabel,
  fetchDownloads,
  heat,
  pct,
  usd,
  weekCompare,
  type AdminMetrics,
  type ReleaseDownloads,
  type Series,
} from "@/lib/adminMetrics";
import { rest } from "@/lib/cloud";
import { formatDate } from "@/lib/format";
import { taskName } from "@/lib/usage";
import { cn, warn } from "@/lib/utils";
import { Announcements, Inbox } from "@/features/settings/AdminPanel";
import { UsersTab } from "./UsersTab";
import { ChartCard, DailyChart, DownloadsChart, MarginChart, RankChart, SERIES, SignupsChart } from "./charts";

/** Planos à venda (o gráfico de margem mostra só estes). */
const PLAN_NAMES: Record<string, string> = { escudeiro_mensal: "Escudeiro mensal" };
const REASONS: Record<string, string> = { caro: "Ficou caro", nao_uso: "Quase não uso", ia_fraca: "IA não ajudou", passei: "Passei!", desisti: "Parei de estudar", outro: "Outro" };
const TASKS = ["questoes", "explicar", "tira_duvidas", "sala_avaliador_aluno", "resumo", "flashcards", "materias_cargo"];

type Tab = "geral" | "usuarios" | "ia" | "pessoas" | "downloads" | "avisos";

/** Tela Admin (só a conta de admin vê no menu; o servidor recusa os outros). */
export default function AdminScreen() {
  const [tab, setTab] = useState<Tab>("geral");
  const [m, setM] = useState<AdminMetrics | null>(null);
  const [s, setS] = useState<Series | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    Promise.all([
      rest<AdminMetrics>("rpc/admin_metrics", { method: "POST", body: {} }),
      rest<Series>("rpc/admin_series", { method: "POST", body: { p_days: 30 } }),
    ]).then(
      ([metrics, series]) => {
        if (!live) return;
        setM(metrics);
        setS(series);
        setError("");
      },
      (e) => live && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
    };
  }, [tick]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <h1 className="retro text-sm text-primary">Admin</h1>
          <p className="text-sm text-muted-foreground">Números do Grifo Quest Cloud. Só a sua conta vê esta tela.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setTick((t) => t + 1)}>
          <RefreshCw /> Atualizar
        </Button>
      </header>

      <SectionTabs
        label="Seções do Admin"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "geral", label: "Visão geral", icon: ChartNoAxesCombined },
          { id: "usuarios", label: "Usuários", icon: Users },
          { id: "ia", label: "IA e moedas", icon: Coins },
          { id: "pessoas", label: "Retenção", icon: Wallet },
          { id: "downloads", label: "Downloads", icon: Download },
          { id: "avisos", label: "Avisos e Ajuda", icon: Megaphone },
        ]}
      />

      {error && <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
      {!m || !s ? (
        tab !== "downloads" && tab !== "avisos" && tab !== "usuarios" && !error && <Loader2 className="size-6 animate-spin text-muted-foreground" />
      ) : (
        <>
          {tab === "geral" && <Overview m={m} s={s} />}
          {tab === "ia" && <AiTab m={m} s={s} onRecalc={() => setTick((t) => t + 1)} />}
          {tab === "pessoas" && <PeopleTab m={m} />}
        </>
      )}
      {tab === "usuarios" && <UsersTab />}
      {tab === "downloads" && <DownloadsTab />}
      {tab === "avisos" && (
        <div className="grid gap-5 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-soft">
            <Announcements />
          </section>
          <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-soft">
            <Inbox />
          </section>
        </div>
      )}
      {m && <p className="text-xs text-muted-foreground">Gerado em {formatDate(m.gerado_em)}.</p>}
    </div>
  );
}

/** Número grande com a variação da última semana contra a anterior. */
function Kpi({ label, value, hint, delta, positiveIsGood = true }: { label: string; value: ReactNode; hint?: string; delta?: { label: string; up: boolean | null }; positiveIsGood?: boolean }) {
  const good = delta?.up === null || delta?.up === undefined ? null : delta.up === positiveIsGood;
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular mt-1 text-2xl font-semibold">{value}</p>
      <div className="mt-1 flex items-center gap-1.5 text-xs">
        {delta && (
          <span className={cn("inline-flex items-center gap-0.5 font-medium", good === null ? "text-muted-foreground" : good ? "text-success" : "text-destructive")}>
            {delta.up === true && <ArrowUpRight className="size-3.5" />}
            {delta.up === false && <ArrowDownRight className="size-3.5" />}
            {delta.label}
          </span>
        )}
        {hint && <span className="text-muted-foreground">{hint}</span>}
      </div>
    </div>
  );
}

function weekDelta(s: Series, key: "cadastros" | "testes" | "moedas" | "custo_usd" | "pedidos") {
  const w = weekCompare(s.dias, key);
  return { value: w.last7, delta: { label: deltaLabel(w.delta, w.last7 > 0, key === "custo_usd" ? undefined : w.prev7), up: w.delta === null ? null : w.delta > 0 ? true : w.delta < 0 ? false : null } };
}

function Alerts({ m }: { m: AdminMetrics }) {
  const alerts = adminAlerts(m);
  if (alerts.length === 0) return null;
  return (
    <ul className="space-y-1.5 rounded-2xl border border-destructive/40 bg-destructive/10 px-5 py-4 text-sm text-destructive">
      {alerts.map((a) => (
        <li key={a} className="flex gap-2">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {a}
        </li>
      ))}
    </ul>
  );
}

function Overview({ m, s }: { m: AdminMetrics; s: Series }) {
  const cad = weekDelta(s, "cadastros");
  const tri = weekDelta(s, "testes");
  const paying = Object.values(m.pagantes_por_plano).reduce((n, v) => n + v, 0);
  return (
    <div className="@container space-y-5">
      <Alerts m={m} />
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        <Kpi label="Contas" value={m.contas.toLocaleString("pt-BR")} hint={`${cad.value} na semana`} delta={cad.delta} />
        <Kpi label="Ativas 7 / 30 dias" value={`${m.ativos_7d} / ${m.ativos_30d}`} hint={m.contas ? `${Math.round((100 * m.ativos_30d) / m.contas)}% das contas` : undefined} />
        <Kpi label="Em teste grátis" value={m.em_trial} hint={`${tri.value} ativados na semana`} delta={tri.delta} />
        <Kpi label="Pagantes · MRR" value={`${paying} · ${brl(m.mrr_centavos)}`} hint="estimado" />
      </div>
      <ChartCard title="Cadastros e testes grátis por dia" hint="Últimos 30 dias">
        <SignupsChart dias={s.dias} />
      </ChartCard>
    </div>
  );
}

function AiTab({ m, s, onRecalc }: { m: AdminMetrics; s: Series; onRecalc: () => void }) {
  const [busy, setBusy] = useState(false);
  const coins = weekDelta(s, "moedas");
  const cost = weekDelta(s, "custo_usd");
  const failures = s.dias.reduce((n, d) => n + d.falhas, 0);
  const requests = s.dias.reduce((n, d) => n + d.pedidos, 0);
  const taskNames = Object.fromEntries(TASKS.map((t) => [t, taskName(t)]));

  async function recalc() {
    setBusy(true);
    try {
      const r = await rest<{ atualizadas: number }>("rpc/admin_recalc_estimates", { method: "POST", body: {} });
      toast(r.atualizadas ? `Estimativas atualizadas em ${r.atualizadas} tarefa(s)/modelo(s)` : "Ainda sem 20 amostras de nenhuma tarefa nos últimos 30 dias", "success");
      onRecalc();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="@container space-y-5">
      <Alerts m={m} />
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        <Kpi label="Custo de IA no mês" value={usd(m.custo_ia_mes_usd)} hint={`${usd(cost.value)} na semana`} delta={cost.delta} positiveIsGood={false} />
        <Kpi label="Moedas gastas (semana)" value={coins.value.toLocaleString("pt-BR")} delta={coins.delta} />
        <Kpi label="Custo por usuário P90" value={usd(m.custo_usuario_usd.p90)} hint={`P50 ${usd(m.custo_usuario_usd.p50)} · P99 ${usd(m.custo_usuario_usd.p99)}`} />
        <Kpi
          label="Assinantes que usam a IA"
          value={m.pct_assinantes_com_ia_mes === null ? "—" : `${m.pct_assinantes_com_ia_mes}%`}
          hint={requests ? `${pct(failures / Math.max(requests + failures, 1))} de falhas (30 d)` : undefined}
        />
      </div>
      <div className="grid gap-5 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <ChartCard title="Moedas gastas por dia" hint="Últimos 30 dias">
          <DailyChart dias={s.dias} field="moedas" label="Moedas" />
        </ChartCard>
        <ChartCard title="Custo de IA por dia" hint="US$, últimos 30 dias">
          <DailyChart dias={s.dias} field="custo_usd" label="Custo" unit="US$ " format={(v) => v.toLocaleString("pt-BR", v < 1 ? { maximumSignificantDigits: 2 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })} />
        </ChartCard>
        <ChartCard title="Margem do P90 por plano" hint="Custo de IA do usuário P90 ÷ preço líquido do plano (menos gateway e imposto)">
          <MarginChart data={m.margem_p90} limit={m.margem_alerta} names={PLAN_NAMES} />
        </ChartCard>
        <ChartCard title="Moedas por tarefa" hint="Mês atual">
          <RankChart data={m.moedas_por_tarefa} label="Moedas" names={taskNames} />
        </ChartCard>
        <ChartCard title="Moedas por modelo" hint="Mês atual">
          <RankChart data={m.moedas_por_modelo} label="Moedas" />
        </ChartCard>
        <ChartCard title="Problema por 100 questões" hint="Questões geradas pela nuvem marcadas com Problema, 30 dias">
          <RankChart data={m.problemas_por_100} label="Por 100 questões" />
        </ChartCard>
      </div>
      <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <Wand2 className="size-5 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">Recalcular estimativas</p>
          <p className="text-xs text-muted-foreground">
            Troca o preço mostrado de cada tarefa pela mediana real de moedas (30 dias, 20+ amostras, arredondada para cima).
          </p>
        </div>
        <Button variant="secondary" disabled={busy} onClick={() => void recalc()}>
          {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />} Recalcular
        </Button>
      </section>
    </div>
  );
}

const cell = (v: number | null) => (v === null ? "—" : `${v}%`);

function HeatCell({ v, color }: { v: number | null; color: string }) {
  return (
    <td className="p-1">
      <span
        className="tabular grid h-9 place-items-center rounded-md text-xs font-medium"
        style={{ background: v === null ? "transparent" : `color-mix(in oklch, ${color} ${Math.round(heat(v) * 100)}%, transparent)`, color: v === null ? "var(--muted-foreground)" : "var(--foreground)" }}
        title={v === null ? "Turma ainda nova demais para medir" : `${v}%`}
      >
        {cell(v)}
      </span>
    </td>
  );
}

function PeopleTab({ m }: { m: AdminMetrics }) {
  return (
    <div className="@container space-y-5">
      <ChartCard title="Retenção por turma" hint="Mês em que a conta foi criada → % ainda ativa e % de assinantes ainda pagando depois de 30, 90 e 365 dias">
        {m.retencao.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem turmas ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="p-1 font-normal">Turma</th>
                  <th className="p-1 text-right font-normal">Contas</th>
                  <th className="p-1 text-center font-normal">Ativas 30 d</th>
                  <th className="p-1 text-center font-normal">90 d</th>
                  <th className="p-1 text-center font-normal">365 d</th>
                  <th className="p-1 text-right font-normal">Assinantes</th>
                  <th className="p-1 text-center font-normal">Pagando 30 d</th>
                  <th className="p-1 text-center font-normal">90 d</th>
                  <th className="p-1 text-center font-normal">365 d</th>
                </tr>
              </thead>
              <tbody>
                {m.retencao.map((c) => (
                  <tr key={c.mes}>
                    <td className="tabular p-1 font-medium">{c.mes.slice(0, 7)}</td>
                    <td className="tabular p-1 text-right">{c.contas}</td>
                    <HeatCell v={c.ativos_30} color={SERIES[0]} />
                    <HeatCell v={c.ativos_90} color={SERIES[0]} />
                    <HeatCell v={c.ativos_365} color={SERIES[0]} />
                    <td className="tabular p-1 text-right">{c.assinantes}</td>
                    <HeatCell v={c.pagando_30} color={SERIES[1]} />
                    <HeatCell v={c.pagando_90} color={SERIES[1]} />
                    <HeatCell v={c.pagando_365} color={SERIES[1]} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">"—" = a turma ainda não completou esse prazo. Cor mais forte = mais gente ficou.</p>
      </ChartCard>
      <ChartCard title="Motivos de cancelamento" hint="Desde o início">
        <RankChart data={m.cancelamentos} label="Cancelamentos" names={REASONS} />
      </ChartCard>
    </div>
  );
}

function DownloadsTab() {
  const [rows, setRows] = useState<ReleaseDownloads[] | null>(null);
  useEffect(() => {
    fetchDownloads().then(setRows, (e) => (setRows([]), warn("downloads do GitHub", e)));
  }, []);
  if (!rows) return <Loader2 className="size-6 animate-spin text-muted-foreground" />;
  const total = rows.reduce((n, r) => n + r.downloads, 0);
  return (
    <div className="@container space-y-5">
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        <Kpi label="Downloads do instalador" value={total.toLocaleString("pt-BR")} hint="inclui atualizações automáticas" />
        <Kpi label="Releases" value={rows.length} />
      </div>
      <ChartCard title="Downloads por release" hint={rows.some((r) => r.prerelease) ? "Barras verdes = beta (prerelease)" : undefined}>
        <DownloadsChart rows={rows} />
      </ChartCard>
    </div>
  );
}
