// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { needsRenewal, planNote, priceLabel, showPlans, type PlanForSale } from "./plans";

const base: PlanForSale = { id: "x", nome: "x", preco_centavos: 1990, periodo: "mensal", moedas_mes: 8000, vagas: null, renova_como: null, renova_preco_centavos: null };

describe("planos", () => {
  it("preço por período", () => {
    expect(priceLabel(base)).toBe("R$ 19,90/mês");
    expect(priceLabel({ preco_centavos: 14900, periodo: "anual" })).toBe("R$ 149,00/ano");
    expect(priceLabel({ preco_centavos: 9900, periodo: "fundador" })).toBe("R$ 99,00 no 1º ano");
  });

  it("fundador explica vagas e a renovação pelo anual", () => {
    const n = planNote({ ...base, id: "ancestral", periodo: "fundador", preco_centavos: 9900, vagas: 7, renova_como: "escudeiro_anual", renova_preco_centavos: 14900 });
    expect(n).toContain("Restam 7 vagas");
    expect(n).toContain("R$ 149,00");
    expect(n).toContain("para sempre");
    expect(planNote({ ...base, periodo: "fundador", vagas: 1 })).toContain("Resta 1 vaga");
  });

  it("quando mostrar os planos e quando pedir para renovar", () => {
    const now = Date.parse("2026-12-01T00:00:00Z");
    const end = (days: number) => new Date(now + days * 86_400_000).toISOString();
    const paid = { active: true, trial: false, cancela_no_fim: false, current_period_end: end(200), pagamento_unico: true };
    expect(showPlans(paid, now)).toBe(false);
    expect(showPlans({ ...paid, trial: true }, now)).toBe(true);
    expect(showPlans({ ...paid, current_period_end: end(20) }, now)).toBe(true);
    expect(needsRenewal(paid, now)).toBe(false);
    expect(needsRenewal({ ...paid, current_period_end: end(10) }, now)).toBe(true);
    expect(needsRenewal({ ...paid, current_period_end: end(10), pagamento_unico: false }, now)).toBe(false);
    expect(needsRenewal({ ...paid, current_period_end: end(10), cancela_no_fim: true }, now)).toBe(false);
  });
});
