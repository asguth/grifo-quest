// SPDX-License-Identifier: AGPL-3.0-only
// Termos de uso e política de privacidade embutidos no app (docs/legal/*.md): abrem num painel, sem
// internet e sem depender de site. A versão aceita fica no servidor (`lib/terms.ts`).

import { marked } from "marked";
import { emit } from "@/lib/bus";
import privacidade from "../../docs/legal/privacidade.md?raw";
import termos from "../../docs/legal/termos.md?raw";

export type LegalDoc = "termos" | "privacidade";

export const LEGAL_TITLE: Record<LegalDoc, string> = { termos: "Termos de uso", privacidade: "Política de privacidade" };

const SOURCES: Record<LegalDoc, string> = { termos, privacidade };

/** Tira as notas internas (`[REVISAR…]`) e o aviso de rascunho; o resto é o texto que vale. */
export function cleanLegal(md: string): string {
  return md
    .replace(/\s*\*\*\[REVISAR[^\]]*\]\*\*/g, "")
    .replace(/\s*\[REVISAR[^\]]*\]/g, "")
    .replace(/^> Rascunho[^\n]*\n(> [^\n]*\n)*/m, "")
    .replace(/\n{3,}/g, "\n\n");
}

/** HTML do documento (texto do próprio repositório, não vem de ninguém de fora). */
export function legalHtml(doc: LegalDoc): string {
  return marked.parse(cleanLegal(SOURCES[doc]), { async: false });
}

/** Abre o documento no painel (montado no App por `LegalHost`). */
export function openLegal(doc: LegalDoc) {
  emit("legal", doc);
}
