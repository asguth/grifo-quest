// SPDX-License-Identifier: AGPL-3.0-only
// Uso das moedas no período (inspirado no "plan usage" do Claude): barra no menu e popup com detalhes.
// O servidor manda saldo e quanto o período dá; aqui só a conta para a tela.

import type { CoinUse } from "@/lib/bindings";
import { formatDate } from "@/lib/format";

export type Usage = {
  /** Moedas gastas no período (o que o período deu − o saldo). */
  used: number;
  total: number;
  left: number;
  /** 0 a 100. */
  pct: number;
  /** "Renova em 07/12" ou "Teste grátis até 07/12". */
  resetLabel: string;
  /** Faixa de cor: tranquilo, atenção (≥ 75%), acabando (≥ 90%). */
  level: "ok" | "warn" | "danger";
};

export function usageOf(a: { coins: number | null; coinsPeriod: number; trial: boolean; periodEnd: string | null }): Usage | null {
  if (a.coins === null || a.coinsPeriod <= 0) return null;
  const left = Math.max(0, a.coins);
  // saldo pode passar do período (sobra de bônus): a barra nunca fica negativa nem passa de 100%
  const total = Math.max(a.coinsPeriod, left);
  const used = total - left;
  const pct = Math.min(100, Math.round((used / total) * 100));
  const when = a.periodEnd ? formatDate(a.periodEnd) : "";
  return {
    used,
    total,
    left,
    pct,
    resetLabel: a.trial ? `Teste grátis até ${when}` : `Renova em ${when}`,
    level: pct >= 90 ? "danger" : pct >= 75 ? "warn" : "ok",
  };
}

const TASK_NAMES: Record<string, string> = {
  questoes: "Questões",
  explicar: "Explicar melhor",
  tira_duvidas: "Tira-dúvidas",
  sala_avaliador_aluno: "Sala de aula",
  resumo: "Resumos e materiais",
  flashcards: "Flashcards",
  materias_cargo: "Matérias do edital",
};

export function taskName(task: string): string {
  return TASK_NAMES[task] ?? task;
}

/** Gasto por tarefa dentro do período (maior primeiro). Falhas não contam (não cobram). */
export function byTask(history: CoinUse[], periodStart: string | null): { task: string; label: string; coins: number; uses: number }[] {
  const from = periodStart ? Date.parse(periodStart) : 0;
  const map = new Map<string, { coins: number; uses: number }>();
  for (const h of history) {
    if (!h.ok || Date.parse(h.created_at) < from) continue;
    const cur = map.get(h.task) ?? { coins: 0, uses: 0 };
    map.set(h.task, { coins: cur.coins + h.moedas, uses: cur.uses + 1 });
  }
  return [...map.entries()].map(([task, v]) => ({ task, label: taskName(task), ...v })).sort((a, b) => b.coins - a.coins);
}
