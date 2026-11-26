// SPDX-License-Identifier: AGPL-3.0-only
// Termos de uso e política de privacidade do Grifo Quest Cloud. A versão aceita fica no servidor
// (`profiles.terms_version`); sem aceite, a IA na nuvem recusa (`termos_pendentes`).

import { rest } from "@/lib/cloud";

export const TERMS_URL = "https://grifoquest.com.br/termos";
export const PRIVACY_URL = "https://grifoquest.com.br/privacidade";

export type TermsStatus = { current: string; accepted: string | null; ok: boolean };

export const termsStatus = () => rest<TermsStatus>("rpc/terms_status", { method: "POST", body: {} });

/** Aceita a versão em vigor (a que o servidor diz agora). */
export async function acceptCurrentTerms(): Promise<TermsStatus> {
  const s = await termsStatus();
  return s.ok ? s : rest<TermsStatus>("rpc/accept_terms", { method: "POST", body: { p_version: s.current } });
}

/** Texto do aviso: primeira vez ("antes de usar a nuvem") ou versão nova ("atualizamos"). */
export function termsPrompt(s: TermsStatus): { title: string; body: string } | null {
  if (s.ok) return null;
  return s.accepted
    ? {
        title: "Atualizamos os termos e a privacidade",
        body: `A versão de ${formatVersion(s.current)} está no ar. Leia e aceite para continuar usando a nuvem do Grifo (IA, backup e comunidade).`,
      }
    : {
        title: "Antes de usar a nuvem do Grifo",
        body: "Leia e aceite os termos de uso e a política de privacidade. Sem conta, nada sai do seu PC; com a nuvem, o que vai e para quem está explicado lá.",
      };
}

/** `2026-11-27` → `27/11/2026`. */
export function formatVersion(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
}
