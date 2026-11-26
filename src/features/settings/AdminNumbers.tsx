// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState, type ReactNode } from "react";
import { Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { adminAlerts, brl, fetchDownloads, pct, usd, type AdminMetrics, type ReleaseDownloads } from "@/lib/adminMetrics";
import { rest } from "@/lib/cloud";
import { formatDate } from "@/lib/format";
import { warn } from "@/lib/utils";

const PLAN_NAMES: Record<string, string> = { escudeiro_mensal: "Escudeiro mensal", escudeiro_anual: "Escudeiro anual", ancestral: "Ancestral" };
const REASONS: Record<string, string> = { caro: "Caro", nao_uso: "Não uso", ia_fraca: "IA fraca", passei: "Passei!", desisti: "Desisti", outro: "Outro" };

function Tile({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl bg-secondary/50 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular text-lg font-semibold">{value}</p>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Pairs({ title, data, names = {} }: { title: string; data: Record<string, number | null>; names?: Record<string, string> }) {
  const rows = Object.entries(data);
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">—</p>
      ) : (
        <ul className="text-sm">
          {rows.map(([k, v]) => (
            <li key={k} className="flex justify-between gap-3 border-t border-border/50 py-0.5">
              <span className="truncate">{names[k] ?? k}</span>
              <span className="tabular">{v === null ? "—" : v.toLocaleString("pt-BR")}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const cell = (v: number | null) => (v === null ? "—" : `${v}%`);

/** Aba Números: lê `rpc/admin_metrics` (só admin) e recalcula as estimativas pela mediana real. */
export function AdminNumbers() {
  const [m, setM] = useState<AdminMetrics | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => void rest<AdminMetrics>("rpc/admin_metrics", { method: "POST", body: {} }).then(setM, toastError);
  useEffect(load, []);

  async function recalc() {
    setBusy(true);
    try {
      const r = await rest<{ atualizadas: number }>("rpc/admin_recalc_estimates", { method: "POST", body: {} });
      toast(r.atualizadas ? `Estimativas atualizadas em ${r.atualizadas} tarefa(s)/modelo(s)` : "Ainda sem 20 amostras de nenhuma tarefa nos últimos 30 dias", "success");
      load();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  if (!m) return <Loader2 className="size-5 animate-spin text-muted-foreground" />;
  const alerts = adminAlerts(m);
  return (
    <div className="space-y-4">
      {alerts.length > 0 && (
        <ul className="space-y-1 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {alerts.map((a) => (
            <li key={a} className="flex gap-2">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {a}
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
        <Tile label="Contas" value={m.contas.toLocaleString("pt-BR")} />
        <Tile label="Ativos 7 / 30 dias" value={`${m.ativos_7d} / ${m.ativos_30d}`} />
        <Tile label="Em teste grátis" value={m.em_trial} />
        <Tile label="MRR estimado" value={brl(m.mrr_centavos)} />
        <Tile label="Fundadores" value={`${m.fundadores_vendidos}`} hint={m.vagas_fundador !== null ? `restam ${m.vagas_fundador} vagas` : undefined} />
        <Tile label="Assinantes com IA no mês" value={m.pct_assinantes_com_ia_mes === null ? "—" : `${m.pct_assinantes_com_ia_mes}%`} />
        <Tile label="Custo de IA no mês" value={usd(m.custo_ia_mes_usd)} />
        <Tile label="Custo/usuário P50 · P90 · P99" value={`${usd(m.custo_usuario_usd.p50)}`} hint={`P90 ${usd(m.custo_usuario_usd.p90)} · P99 ${usd(m.custo_usuario_usd.p99)}`} />
      </div>

      <div className="grid gap-4 @lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Margem do P90 (custo P90 ÷ líquido do plano; alerta acima de {pct(m.margem_alerta)})</p>
          <ul className="text-sm">
            {Object.entries(m.margem_p90).map(([plan, g]) => (
              <li key={plan} className="flex justify-between gap-3 border-t border-border/50 py-0.5">
                <span>{PLAN_NAMES[plan] ?? plan}</span>
                <span className={g.margem > m.margem_alerta ? "tabular font-semibold text-destructive" : "tabular"}>
                  {pct(g.margem)} · R$ {g.custo_p90_brl.toLocaleString("pt-BR")} de R$ {g.liquido_mes_brl.toLocaleString("pt-BR")}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <Pairs title="Pagantes por plano" data={m.pagantes_por_plano} names={PLAN_NAMES} />
        <Pairs title="Moedas por tarefa (mês)" data={m.moedas_por_tarefa} />
        <Pairs title="Moedas por modelo (mês)" data={m.moedas_por_modelo} />
        <Pairs title="Problema por 100 questões (30 dias)" data={m.problemas_por_100} />
        <Pairs title="Motivos de cancelamento" data={m.cancelamentos} names={REASONS} />
      </div>

      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">Retenção por turma (mês de criação da conta): ativos e assinantes ainda pagando em 30/90/365 dias</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-1 font-normal">Turma</th>
                <th className="py-1 text-right font-normal">Contas</th>
                <th className="py-1 text-right font-normal">30 · 90 · 365</th>
                <th className="py-1 text-right font-normal">Assinantes</th>
                <th className="py-1 text-right font-normal">30 · 90 · 365</th>
              </tr>
            </thead>
            <tbody>
              {m.retencao.map((c) => (
                <tr key={c.mes} className="tabular border-t border-border/50">
                  <td className="py-0.5">{c.mes.slice(0, 7)}</td>
                  <td className="py-0.5 text-right">{c.contas}</td>
                  <td className="py-0.5 text-right">{`${cell(c.ativos_30)} · ${cell(c.ativos_90)} · ${cell(c.ativos_365)}`}</td>
                  <td className="py-0.5 text-right">{c.assinantes}</td>
                  <td className="py-0.5 text-right">{`${cell(c.pagando_30)} · ${cell(c.pagando_90)} · ${cell(c.pagando_365)}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => void recalc()}>
          {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />} Recalcular estimativas
        </Button>
        <span className="text-xs text-muted-foreground">Mediana real de moedas por tarefa e modelo nos últimos 30 dias (com 20+ amostras), arredondada para cima.</span>
      </div>
      <p className="text-[11px] text-muted-foreground">Gerado {formatDate(m.gerado_em)}.</p>
    </div>
  );
}

/** Aba Downloads: soma de downloads do instalador por release (API pública do GitHub, sem token). */
export function AdminDownloads() {
  const [rows, setRows] = useState<ReleaseDownloads[] | null>(null);
  useEffect(() => {
    fetchDownloads().then(setRows, (e) => (setRows([]), warn("downloads do GitHub", e)));
  }, []);
  if (!rows) return <Loader2 className="size-5 animate-spin text-muted-foreground" />;
  const total = rows.reduce((n, r) => n + r.downloads, 0);
  return (
    <div className="space-y-2">
      <p className="text-sm">
        <b className="tabular">{total.toLocaleString("pt-BR")}</b> downloads do instalador no total (inclui as atualizações automáticas).
      </p>
      <ul className="text-sm">
        {rows.map((r) => (
          <li key={r.tag} className="flex justify-between gap-3 border-t border-border/50 py-0.5">
            <span>
              {r.tag}
              {r.prerelease && <span className="ml-2 text-xs text-muted-foreground">beta</span>}
              <span className="ml-2 text-xs text-muted-foreground">{r.published_at ? formatDate(r.published_at) : ""}</span>
            </span>
            <span className="tabular">{r.downloads.toLocaleString("pt-BR")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
