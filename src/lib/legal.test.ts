// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { cleanLegal, legalHtml } from "./legal";

describe("termos e privacidade no app", () => {
  it("notas internas não aparecem para a pessoa", () => {
    const md = "# T\n\n> Rascunho escrito em linguagem simples. Trechos marcados\n> com [REVISAR] dependem.\n\nCNPJ **[REVISAR: preencher]**.\nIdade **[REVISAR]**\n";
    const out = cleanLegal(md);
    expect(out).not.toContain("REVISAR");
    expect(out).not.toContain("Rascunho");
    expect(out).toContain("CNPJ.");
  });

  it("os dois documentos renderizam com o aviso do Gemini e sem notas internas", () => {
    const priv = legalHtml("privacidade");
    expect(priv).toContain("<table>");
    expect(priv).toContain("nível gratuito");
    expect(priv).not.toContain("REVISAR");
    const termos = legalHtml("termos");
    expect(termos).toContain("A IA erra");
    expect(termos).not.toContain("REVISAR");
  });
});
