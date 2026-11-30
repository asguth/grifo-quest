// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { autoExplanation, cloudNotice, formatCoins, parseLevel, routeOptions } from "./cloudAi";

describe("aviso da nuvem", () => {
  it("sem moedas no Caprichado sugere o Econômico; no Econômico, assinar", () => {
    expect(cloudNotice("sem_moedas", "caprichado", "Acabou").action).toEqual({ kind: "economico", label: "Usar o Econômico" });
    expect(cloudNotice("sem_moedas", "economico", "Acabou").action).toEqual({ kind: "conta", label: "Assinar" });
  });

  it("sem plano e sem login levam à Conta; o resto só avisa", () => {
    expect(cloudNotice("sem_plano", "economico", "x").action).toEqual({ kind: "teste", label: "Ativar teste grátis" });
    expect(cloudNotice("nao_autenticado", "economico", "x").action).toEqual({ kind: "entrar", label: "Entrar" });
    expect(cloudNotice("termos_pendentes", "economico", "x").action?.kind).toBe("termos");
    expect(cloudNotice("teto_diario", "economico", "Volta amanhã").action).toBeNull();
    expect(cloudNotice("ia_desligada", "caprichado", "Desligada").text).toBe("Desligada");
  });
});

describe("rotas da Configurações → IA", () => {
  const ids = (o: [string, string][]) => o.map(([v]) => v);

  it("Automático sempre, Ollama só com placa, nuvem do Grifo só logado", () => {
    expect(ids(routeOptions({ local: false, keys: [], grifo: false }, "auto"))).toEqual(["auto", "claude", "chatgpt"]);
    expect(ids(routeOptions({ local: true, keys: [["gemini", "Gemini"]], grifo: true }, "auto"))).toEqual(["auto", "ollama", "claude", "chatgpt", "grifo", "gemini"]);
  });

  it("a rota atual nunca some (ex.: saiu da conta com a nuvem escolhida)", () => {
    expect(routeOptions({ local: false, keys: [], grifo: false }, "grifo").at(-1)).toEqual(["grifo", "Nuvem do Grifo"]);
  });

  it("explica a ordem do Automático", () => {
    expect(autoExplanation(true, true)).toBe("Automático usa o Ollama no seu PC, depois o Claude ou o ChatGPT da sua assinatura, depois a nuvem do Grifo (com plano ativo).");
    expect(autoExplanation(false, false)).toBe("Automático usa o Claude ou o ChatGPT da sua assinatura.");
  });
});

describe("formatos", () => {
  it("nível salvo e moedas", () => {
    expect(parseLevel(null)).toBe("economico");
    expect(parseLevel("caprichado")).toBe("caprichado");
    expect(parseLevel("lixo")).toBe("economico");
    expect(formatCoins(8000)).toBe("8.000 moedas");
    expect(formatCoins(1)).toBe("1 moeda");
  });
});
