// SPDX-License-Identifier: AGPL-3.0-only
// Painel do admin: tipos de `rpc/admin_metrics` e o que vira alerta. Quem calcula é o servidor.

export type Margin = { custo_p90_brl: number; liquido_mes_brl: number; margem: number };

export type Cohort = {
  mes: string;
  contas: number;
  ativos_30: number | null;
  ativos_90: number | null;
  ativos_365: number | null;
  assinantes: number;
  pagando_30: number | null;
  pagando_90: number | null;
  pagando_365: number | null;
};

export type AdminMetrics = {
  gerado_em: string;
  contas: number;
  ativos_7d: number;
  ativos_30d: number;
  em_trial: number;
  pagantes_por_plano: Record<string, number>;
  fundadores_vendidos: number;
  vagas_fundador: number | null;
  mrr_centavos: number;
  retencao: Cohort[];
  cancelamentos: Record<string, number>;
  pct_assinantes_com_ia_mes: number | null;
  custo_ia_mes_usd: number;
  custo_usuario_usd: { p50: number | null; p90: number | null; p99: number | null };
  margem_p90: Record<string, Margin>;
  margem_alerta: number;
  moedas_por_tarefa: Record<string, number>;
  moedas_por_modelo: Record<string, number>;
  reservas_presas: number;
  problemas_por_100: Record<string, number | null>;
};

/** O que pede atenção agora (vazio = tudo bem). */
export function adminAlerts(m: Pick<AdminMetrics, "margem_p90" | "margem_alerta" | "reservas_presas">): string[] {
  const out: string[] = [];
  for (const [plan, g] of Object.entries(m.margem_p90)) {
    if (g.margem > m.margem_alerta) {
      out.push(`Margem do P90 em ${plan}: ${pct(g.margem)} do líquido (limite ${pct(m.margem_alerta)}). Ajuste cota ou modelo.`);
    }
  }
  if (m.reservas_presas > 0) out.push(`${m.reservas_presas} reserva(s) aberta(s) há mais de 10 min: o job de expirar parou?`);
  return out;
}

export function pct(v: number): string {
  return `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

export function brl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function usd(v: number | null | undefined): string {
  return v === null || v === undefined ? "—" : `US$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

type Release = { tag_name: string; name: string | null; prerelease: boolean; published_at: string | null; assets: { name: string; download_count: number }[] };
export type ReleaseDownloads = { tag: string; prerelease: boolean; published_at: string | null; downloads: number };

/** Downloads por release: só os instaladores (`.exe`), não o `.sig` nem o `latest.json` do updater. */
export function downloadsByRelease(list: Release[]): ReleaseDownloads[] {
  return list.map((r) => ({
    tag: r.tag_name,
    prerelease: r.prerelease,
    published_at: r.published_at,
    downloads: r.assets.filter((a) => a.name.endsWith(".exe")).reduce((n, a) => n + a.download_count, 0),
  }));
}

export async function fetchDownloads(): Promise<ReleaseDownloads[]> {
  const res = await fetch("https://api.github.com/repos/asguth/grifo-quest/releases?per_page=50", { headers: { Accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error(`GitHub respondeu ${res.status}`);
  return downloadsByRelease((await res.json()) as Release[]);
}
