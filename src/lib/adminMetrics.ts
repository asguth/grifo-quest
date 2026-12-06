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

// ---- séries diárias (`rpc/admin_series`) para os gráficos da tela Admin ----

export type Day = { dia: string; cadastros: number; testes: number; pedidos: number; falhas: number; moedas: number; custo_usd: number };
export type Series = { dias: Day[] };

type Numeric = Exclude<keyof Day, "dia">;

/** Últimos 7 dias contra os 7 anteriores (para o número do topo e a setinha). `delta` em fração. */
export function weekCompare(dias: Day[], key: Numeric): { last7: number; prev7: number; delta: number | null } {
  const sum = (xs: Day[]) => xs.reduce((n, d) => n + Number(d[key] ?? 0), 0);
  const last7 = sum(dias.slice(-7));
  const prev7 = sum(dias.slice(-14, -7));
  return { last7, prev7, delta: prev7 > 0 ? (last7 - prev7) / prev7 : null };
}

/** "+12%", "−30%" ou "novo" (sem base de comparação). Contagem com base pequena (`prev` < 5) vira
 *  "antes N": "−100%" sobre 1 cadastro é alarme falso. */
export function deltaLabel(delta: number | null, hasNow: boolean, prev?: number): string {
  if (delta === null) return hasNow ? "novo" : "—";
  if (prev !== undefined && prev < 5) return `antes ${prev.toLocaleString("pt-BR")}`;
  const pct = Math.round(delta * 100);
  return `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}%`;
}

/** Opacidade da célula do mapa de calor (0–100%) numa cor só: mais retido = mais forte. */
export function heat(pct: number | null): number {
  if (pct === null) return 0;
  return Math.round(12 + (Math.max(0, Math.min(100, pct)) / 100) * 78) / 100;
}

/** "30/11" de um ISO de data. */
export function dayLabel(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}`;
}

// ---- lista de usuários (`rpc/admin_users`) ----

export type AdminUser = {
  id: string;
  email: string | null;
  created_at: string;
  handle: string | null;
  display_name: string | null;
  photo_url: string | null;
  last_seen_at: string | null;
  plan_id: string | null;
  status: string | null;
  current_period_end: string | null;
  cancela_no_fim: boolean;
  valendo: boolean;
  completo: boolean;
  admin: boolean;
  usou_teste: boolean;
  moedas: number;
};
export type AdminUsers = { total: number; usuarios: AdminUser[] };
export type UserFilter = "todos" | "teste" | "pagantes" | "gratis" | "incompletos" | "ativos_7d";

/** Situação da conta numa palavra (e o tom do selo). */
export function userSituation(u: Pick<AdminUser, "valendo" | "status" | "cancela_no_fim" | "completo" | "usou_teste">): { label: string; tone: "primary" | "success" | "muted" | "warning" } {
  if (!u.completo) return { label: "Cadastro incompleto", tone: "warning" };
  if (u.valendo && u.status === "trial") return { label: "Em teste", tone: "primary" };
  if (u.valendo) return { label: u.cancela_no_fim ? "Pagante (cancelando)" : "Pagante", tone: "success" };
  return { label: u.usou_teste ? "Grátis (teste usado)" : "Grátis", tone: "muted" };
}
