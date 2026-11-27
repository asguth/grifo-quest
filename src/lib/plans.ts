// SPDX-License-Identifier: AGPL-3.0-only
// Planos à venda e assinatura: preços e vagas vêm do servidor (`rpc/plans_for_sale`); assinar e
// cancelar passam pelas Edge Functions `checkout` e `cancel`. O app só mostra.

import { callFunction, rest } from "@/lib/cloud";

export type PlanForSale = {
  id: string;
  nome: string;
  preco_centavos: number;
  periodo: "mensal" | "anual" | "fundador";
  moedas_mes: number;
  /** Só no fundador: vagas que dá para comprar agora. */
  vagas: number | null;
  renova_como: string | null;
  renova_preco_centavos: number | null;
};

export const plansForSale = () => rest<PlanForSale[]>("rpc/plans_for_sale", { method: "POST", body: {} });

export const startCheckout = (planId: string) => callFunction<{ url: string }>("checkout", { plan_id: planId });

export const CANCEL_REASONS: { id: string; label: string }[] = [
  { id: "caro", label: "Ficou caro" },
  { id: "nao_uso", label: "Quase não uso" },
  { id: "ia_fraca", label: "A IA não ajudou" },
  { id: "passei", label: "Passei no concurso!" },
  { id: "desisti", label: "Parei de estudar" },
  { id: "outro", label: "Outro motivo" },
];

export const cancelSubscription = (motivo: string, texto: string) =>
  callFunction<{ ok: boolean; ate: string | null }>("cancel", { motivo, texto: texto.trim() || null });

export function price(cents: number): string {
  // o Intl põe espaço não separável depois do "R$"; espaço comum fica igual em todo texto e teste
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\s/g, " ");
}

/** "R$ 19,90/mês", "R$ 149,00/ano", "R$ 99,00 no 1º ano". */
export function priceLabel(p: Pick<PlanForSale, "preco_centavos" | "periodo">): string {
  const v = price(p.preco_centavos);
  return p.periodo === "mensal" ? `${v}/mês` : p.periodo === "anual" ? `${v}/ano` : `${v} no 1º ano`;
}

/** Linha de detalhe do card (o fundador explica vagas e renovação). */
export function planNote(p: PlanForSale): string {
  if (p.periodo === "fundador") {
    const vagas = p.vagas === null ? "" : p.vagas === 1 ? "Resta 1 vaga, que não reabre. " : `Restam ${p.vagas} vagas, que não reabrem. `;
    const renova = p.renova_preco_centavos !== null ? `Depois do 1º ano, renova pelo preço do anual (${price(p.renova_preco_centavos)}, hoje). ` : "";
    return `${vagas}${renova}Selo e skin de fundador para sempre.`;
  }
  if (p.periodo === "anual") {
    const mes = Math.round(p.preco_centavos / 12);
    return `Equivale a ${price(mes)}/mês. Pix ou cartão, sem cobrança automática: avisamos antes de vencer.`;
  }
  return "Cartão, renova todo mês. Cancele quando quiser.";
}

/** Mostrar os planos à venda? Sem plano pago, no teste, cancelando, ou a 30 dias de vencer. */
export function showPlans(p: { active: boolean; trial: boolean; cancela_no_fim: boolean; current_period_end: string | null }, now = Date.now()): boolean {
  if (!p.active || p.trial || p.cancela_no_fim) return true;
  return !!p.current_period_end && new Date(p.current_period_end).getTime() - now < 30 * 86_400_000;
}

/** Pagamento único perto do fim (15 dias): o app pede para renovar. */
export function needsRenewal(p: { active: boolean; pagamento_unico: boolean; cancela_no_fim: boolean; current_period_end: string | null }, now = Date.now()): boolean {
  if (!p.active || !p.pagamento_unico || p.cancela_no_fim || !p.current_period_end) return false;
  return new Date(p.current_period_end).getTime() - now < 15 * 86_400_000;
}
