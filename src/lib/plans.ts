// SPDX-License-Identifier: AGPL-3.0-only
// Planos à venda e assinatura: teste grátis, preços, vagas e o aviso do beta vêm do servidor
// (`rpc/public_offer`, também sem conta); assinar e cancelar passam pelas Edge Functions `checkout` e
// `cancel`. O app só mostra.

import { useEffect, useState } from "react";
import { commands, type CloudOffer_Serialize as CloudOffer, type PlanForSale_Serialize as Plan } from "@/lib/bindings";
import { callFunction } from "@/lib/cloud";
import { formatCoins } from "@/lib/cloudAi";
import { warn } from "@/lib/utils";

export type PlanForSale = Plan;
export type { CloudOffer };

let offerCache: { at: number; p: Promise<CloudOffer> } | null = null;

/** Oferta do servidor (guardada 10 min; `fresh` busca de novo, ex.: depois de entrar). */
export function loadOffer(fresh = false): Promise<CloudOffer> {
  if (!fresh && offerCache && Date.now() - offerCache.at < 10 * 60_000) return offerCache.p;
  const p = commands.cloudOffer();
  offerCache = { at: Date.now(), p };
  p.catch(() => {
    offerCache = null;
  });
  return p;
}

/** Oferta para a tela (null enquanto carrega ou sem nuvem). */
export function useOffer(): CloudOffer | null {
  const [offer, setOffer] = useState<CloudOffer | null>(null);
  useEffect(() => {
    let live = true;
    loadOffer().then(
      (o) => {
        if (live) setOffer(o);
      },
      (e) => warn("ler a oferta da nuvem", e),
    );
    return () => {
      live = false;
    };
  }, []);
  return offer;
}

/** "7 dias grátis" */
export function trialDays(o: Pick<CloudOffer, "teste_dias">): string {
  return o.teste_dias === 1 ? "1 dia grátis" : `${o.teste_dias} dias grátis`;
}

/** "7 dias grátis com 1.500 moedas" */
export function trialLabel(o: Pick<CloudOffer, "teste_dias" | "teste_moedas">): string {
  return `${trialDays(o)} com ${formatCoins(o.teste_moedas)}`;
}

/** Plano de entrada (o mensal mais barato), para "depois, R$ 19,90/mês". */
export function entryPlan(o: Pick<CloudOffer, "planos">): PlanForSale | null {
  const mensal = o.planos.filter((p) => p.periodo === "mensal");
  return (mensal.length ? mensal : o.planos).slice().sort((a, b) => a.preco_centavos - b.preco_centavos)[0] ?? null;
}

/** "Escudeiro do Grifo (R$ 19,90/mês)" ou "" sem plano à venda. */
export function entryPlanLabel(o: Pick<CloudOffer, "planos">): string {
  const p = entryPlan(o);
  return p ? `${p.nome} (${priceLabel(p)})` : "";
}

/** Pagamento único (anual/fundador) e o caminho antigo da mensal: URL do Mercado Pago no navegador. */
export const startCheckout = (planId: string) => callFunction<{ url: string }>("checkout", { plan_id: planId });

/** Mensal no cartão, sem conta no Mercado Pago: dados do formulário de cartão (chave pública, valor). */
export type CardCheckout = { public_key: string; valor_centavos: number; email: string };
export const prepareCard = (planId: string) => callFunction<CardCheckout>("checkout", { plan_id: planId, preparar: true });

/** Cria a assinatura com o token do cartão (o número nunca passa pelo app nem pelo servidor). */
export const subscribeWithCard = (planId: string, cardToken: string) =>
  callFunction<{ ok: boolean; assinatura: string; status: string }>("checkout", { plan_id: planId, card_token_id: cardToken });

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
