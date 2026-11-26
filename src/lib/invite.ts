// SPDX-License-Identifier: AGPL-3.0-only
// Convite do beta fechado: 14 dias e 3.000 moedas no teste grátis. Quem valida é o servidor
// (`rpc/redeem_invite`); aqui só normalizamos o que a pessoa digitou e escolhemos a mensagem.

import { rest } from "@/lib/cloud";

/** `grifo abcd efgh` → `GRIFO-ABCD-EFGH`; vazio continua vazio. */
export function normalizeInvite(raw: string): string {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!s) return "";
  const body = s.startsWith("GRIFO") ? s.slice(5) : s;
  return body.length === 8 ? `GRIFO-${body.slice(0, 4)}-${body.slice(4)}` : raw.trim().toUpperCase();
}

export function looksLikeInvite(code: string): boolean {
  return /^GRIFO-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code);
}

export type InviteResult = "ok" | "invalido" | "usado" | "ja_resgatou" | "nao_e_trial";

export function inviteMessage(r: InviteResult): { text: string; good: boolean } {
  switch (r) {
    case "ok":
      return { text: "Convite aceito: seu teste grátis vale 14 dias com 3.000 moedas. Bem-vindo ao beta!", good: true };
    case "ja_resgatou":
      return { text: "Sua conta já usou um convite.", good: true };
    case "usado":
      return { text: "Esse convite já foi usado. Você entrou com o teste grátis normal (7 dias).", good: false };
    case "nao_e_trial":
      return { text: "Convites valem só para contas no teste grátis.", good: false };
    default:
      return { text: "Convite não encontrado. Você entrou com o teste grátis normal (7 dias).", good: false };
  }
}

export const redeemInvite = (code: string) => rest<InviteResult>("rpc/redeem_invite", { method: "POST", body: { p_code: code } });
