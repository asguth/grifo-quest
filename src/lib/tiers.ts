/**
 * Selos do Grifo Quest Cloud (o texto `plan` do servidor, que segue o plano: escudeiro_mensal e
 * escudeiro_anual → escudeiro; ancestral → ancestral; fundador mantém o selo para sempre).
 * Os planos à venda (preço, vagas) vêm do servidor (`lib/plans.ts`); aqui só a cara do selo.
 */
export type TierId = "escudeiro" | "forjador" | "ancestral";

export type Tier = {
  id: TierId;
  name: string;
  /** Uma linha do que o plano é. */
  tagline: string;
  perks: string[];
  /** Cores do selo: fundo, texto e borda (funcionam no claro e no escuro). */
  tone: { bg: string; fg: string; ring: string };
  /** Selo antigo, fora da venda: só aparece em quem já tinha. */
  legacy?: boolean;
};

export const TIERS: Tier[] = [
  {
    id: "escudeiro",
    name: "Escudeiro do Grifo",
    tagline: "Sua entrada na nuvem do Grifo.",
    perks: ["IA na nuvem sem placa de vídeo (8.000 moedas por mês)", "Backup dos estudos na nuvem", "Comunidade, fórum e mensagens"],
    tone: { bg: "oklch(0.62 0.1 230 / 0.16)", fg: "oklch(0.72 0.12 230)", ring: "oklch(0.62 0.1 230 / 0.45)" },
  },
  {
    // ponytail: plano do pré-lançamento, fora da venda; o servidor ainda pode mandar em contas antigas
    id: "forjador",
    name: "Forjador de Penas",
    tagline: "Quem ajudou a forjar o Grifo Quest.",
    perks: ["Tudo do Escudeiro"],
    tone: { bg: "oklch(0.65 0.15 45 / 0.16)", fg: "oklch(0.74 0.15 50)", ring: "oklch(0.65 0.15 45 / 0.45)" },
    legacy: true,
  },
  {
    id: "ancestral",
    name: "Grifo Ancestral",
    tagline: "Fundador: está com o Grifo desde o primeiro voo.",
    perks: ["Tudo do Escudeiro", "Selo e skin de fundador para sempre"],
    tone: { bg: "oklch(0.8 0.14 90 / 0.18)", fg: "oklch(0.82 0.15 85)", ring: "oklch(0.8 0.14 90 / 0.55)" },
  },
];

export function tierOf(plan: string | null | undefined): Tier | null {
  return TIERS.find((t) => t.id === plan) ?? null;
}
