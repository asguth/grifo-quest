// SPDX-License-Identifier: AGPL-3.0-only
// Consentimento para a IA na nuvem do Grifo (LGPD art. 8º e 33, VIII): enquanto a nuvem usar o nível
// gratuito do Google Gemini, o texto de cada pedido só sai com a permissão da pessoa. O registro fica no
// servidor (eventos só de inserção); a Edge Function `ai` recusa sem ele (`consentimento_pendente`).

import { rest } from "@/lib/cloud";

export type AiConsent = { exigido: boolean; versao: string; ativo: boolean; em: string | null };
type Consents = { ia_nuvem: AiConsent };

export async function aiConsent(): Promise<AiConsent> {
  return (await rest<Consents>("rpc/my_consents", { method: "POST", body: {} })).ia_nuvem;
}

/** Permitir (true) ou retirar (false). Retirar é tão fácil quanto dar (art. 8º, §5º). */
export async function setAiConsent(granted: boolean): Promise<AiConsent> {
  return (await rest<Consents>("rpc/set_consent", { method: "POST", body: { p_kind: "ia_nuvem", p_granted: granted } })).ia_nuvem;
}

/** O que mostrar: nada (não exigido), "permitido" ou "falta permitir". */
export function consentState(c: AiConsent | null): "livre" | "ativo" | "pendente" | null {
  if (!c) return null;
  if (!c.exigido) return "livre";
  return c.ativo ? "ativo" : "pendente";
}
