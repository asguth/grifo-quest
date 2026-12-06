// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { byTask, usageOf } from "./usage";

describe("uso das moedas", () => {
  it("barra do período e o rótulo do fim", () => {
    const u = usageOf({ coins: 1200, coinsPeriod: 1500, trial: true, periodEnd: "2026-12-07T12:00:00Z" });
    expect(u).toMatchObject({ used: 300, total: 1500, left: 1200, pct: 20, level: "ok" });
    expect(u?.resetLabel).toMatch(/^Teste grátis até /);
    expect(usageOf({ coins: 700, coinsPeriod: 8000, trial: false, periodEnd: "2026-12-30T00:00:00Z" })?.level).toBe("danger");
    expect(usageOf({ coins: 1900, coinsPeriod: 8000, trial: false, periodEnd: null })?.level).toBe("warn");
  });

  it("sem plano não tem barra; saldo acima do período não quebra", () => {
    expect(usageOf({ coins: null, coinsPeriod: 0, trial: false, periodEnd: null })).toBeNull();
    expect(usageOf({ coins: 9000, coinsPeriod: 8000, trial: false, periodEnd: null })).toMatchObject({ pct: 0, used: 0 });
  });

  it("gasto por tarefa no período, sem contar falhas", () => {
    const h = [
      { created_at: "2026-11-29T10:00:00Z", task: "questoes", model: "m", moedas: 72, ok: true },
      { created_at: "2026-12-01T10:00:00Z", task: "questoes", model: "m", moedas: 70, ok: true },
      { created_at: "2026-12-01T11:00:00Z", task: "explicar", model: "m", moedas: 20, ok: true },
      { created_at: "2026-12-01T12:00:00Z", task: "explicar", model: "m", moedas: 0, ok: false },
    ];
    expect(byTask(h, "2026-11-30T00:00:00Z")).toEqual([
      { task: "questoes", label: "Questões", coins: 70, uses: 1 },
      { task: "explicar", label: "Explicar melhor", coins: 20, uses: 1 },
    ]);
  });
});
