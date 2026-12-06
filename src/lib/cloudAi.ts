// SPDX-License-Identifier: AGPL-3.0-only
// IA na nuvem do Grifo no front: que ação o aviso do Grifinho oferece para cada erro do servidor e
// quais rotas a Configurações → IA mostra. Lógica pura (testada); quem cobra é o servidor.

import type { CloudLevel, Route } from "@/lib/bindings";

/** O que o botão do aviso faz. */
export type NoticeAction = "conta" | "economico" | "termos" | "entrar" | "teste" | "consentimento";

export type Notice = { text: string; action: { kind: NoticeAction; label: string } | null };

/** Aviso para um erro da nuvem (o texto vem do servidor; aqui só escolhemos o botão). */
export function cloudNotice(code: string, level: CloudLevel, message: string): Notice {
  switch (code) {
    case "sem_moedas":
      // no Caprichado, o Econômico gasta bem menos e pode caber no que sobrou
      return level === "caprichado"
        ? { text: message, action: { kind: "economico", label: "Usar o Econômico" } }
        : { text: message, action: { kind: "conta", label: "Assinar" } };
    case "sem_plano":
      // o servidor diz se o teste ainda vale; se já usou, a resposta do botão manda assinar
      return { text: message, action: { kind: "teste", label: "Ativar teste grátis" } };
    case "nao_autenticado":
      return { text: message, action: { kind: "entrar", label: "Entrar" } };
    case "termos_pendentes":
      return { text: message, action: { kind: "termos", label: "Ler e aceitar" } };
    case "consentimento_pendente":
      return { text: message, action: { kind: "consentimento", label: "Ver e permitir" } };
    default:
      return { text: message, action: null };
  }
}

export const LEVELS: { id: CloudLevel; label: string; hint: string }[] = [
  { id: "economico", label: "Econômico", hint: "rápido, gasta menos moedas" },
  { id: "caprichado", label: "Caprichado", hint: "texto mais cuidadoso, gasta mais" },
];

export function parseLevel(v: string | null): CloudLevel {
  return v === "caprichado" ? "caprichado" : "economico";
}

export type RouteContext = {
  /** Placa de vídeo com IA local. */
  local: boolean;
  /** IAs com chave de API salva (id da rota e nome). */
  keys: [Route, string][];
  /** Build com nuvem e conta logada: a nuvem do Grifo aparece (quem libera de verdade é o servidor). */
  grifo: boolean;
};

/** Opções de rota: Automático sempre; Ollama só com placa; nuvem do Grifo só logado; IAs por chave
 *  só com chave salva; a atual sempre, para não sumir da tela. */
export function routeOptions(ctx: RouteContext, current: Route): [Route, string][] {
  const all: [Route, string][] = [
    ["auto", "Automático"],
    ...(ctx.local ? ([["ollama", "Ollama"]] as [Route, string][]) : []),
    ["claude", "Claude"],
    ["chatgpt", "ChatGPT"],
    ...(ctx.grifo ? ([["grifo", "Nuvem do Grifo"]] as [Route, string][]) : []),
    ...ctx.keys,
  ];
  if (!all.some(([v]) => v === current)) all.push([current, current === "grifo" ? "Nuvem do Grifo" : current]);
  return all;
}

/** Como o Automático escolhe, em uma frase para a tela. */
export function autoExplanation(local: boolean, grifo: boolean): string {
  const steps = [local ? "o Ollama no seu PC" : null, "o Claude ou o ChatGPT da sua assinatura", grifo ? "a nuvem do Grifo (com plano ativo)" : null].filter(Boolean);
  return `Automático usa ${steps.join(", depois ")}.`;
}

/** Moedas com separador de milhar (pt-BR). */
export function formatCoins(n: number): string {
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? "moeda" : "moedas"}`;
}
