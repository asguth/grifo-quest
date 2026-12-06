// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { adminAlerts, dayLabel, deltaLabel, downloadsByRelease, heat, pct, userSituation, weekCompare, type Day } from "./adminMetrics";

describe("alertas do painel", () => {
  it("margem do P90 acima de 25% e reserva presa viram alerta", () => {
    const ok = { margem_p90: { escudeiro_mensal: { custo_p90_brl: 2, liquido_mes_brl: 17.71, margem: 0.11 } }, margem_alerta: 0.25, reservas_presas: 0 };
    expect(adminAlerts(ok)).toEqual([]);
    const bad = { ...ok, margem_p90: { escudeiro_mensal: { custo_p90_brl: 5, liquido_mes_brl: 17.71, margem: 0.2823 } }, reservas_presas: 2 };
    const a = adminAlerts(bad);
    expect(a).toHaveLength(2);
    expect(a[0]).toContain("28,2%");
    expect(a[1]).toContain("2 reserva");
  });

  it("porcentagem em pt-BR", () => {
    expect(pct(0.25)).toBe("25%");
  });
});

describe("downloads por release", () => {
  it("conta só os instaladores", () => {
    const r = downloadsByRelease([
      {
        tag_name: "v0.6.1",
        name: null,
        prerelease: false,
        published_at: "2026-11-26T00:00:00Z",
        assets: [
          { name: "Grifo-Quest_0.6.1_x64-setup.exe", download_count: 40 },
          { name: "Grifo-Quest_0.6.1_x64-setup.exe.sig", download_count: 900 },
          { name: "latest.json", download_count: 5000 },
        ],
      },
    ]);
    expect(r).toEqual([{ tag: "v0.6.1", prerelease: false, published_at: "2026-11-26T00:00:00Z", downloads: 40 }]);
  });
});


describe("séries da tela Admin", () => {
  const day = (i: number, cadastros: number): Day => ({ dia: `2026-11-${String(i).padStart(2, "0")}`, cadastros, testes: 0, pedidos: 0, falhas: 0, moedas: 0, custo_usd: 0 });
  const dias = Array.from({ length: 14 }, (_, i) => day(i + 1, i < 7 ? 1 : 2));

  it("compara a última semana com a anterior", () => {
    expect(weekCompare(dias, "cadastros")).toEqual({ last7: 14, prev7: 7, delta: 1 });
    expect(deltaLabel(1, true)).toBe("+100%");
    expect(deltaLabel(-0.3, true)).toBe("−30%");
    expect(deltaLabel(null, true)).toBe("novo");
    expect(deltaLabel(null, false)).toBe("—");
    expect(deltaLabel(-1, false, 1)).toBe("antes 1");
    expect(deltaLabel(0.5, true, 10)).toBe("+50%");
  });

  it("calor da retenção e rótulo do dia", () => {
    expect(heat(null)).toBe(0);
    expect(heat(0)).toBe(0.12);
    expect(heat(100)).toBe(0.9);
    expect(dayLabel("2026-11-30")).toBe("30/11");
  });
});

describe("situação na lista de usuários", () => {
  const base = { valendo: false, status: null, cancela_no_fim: false, completo: true, usou_teste: false };
  it("uma palavra por conta", () => {
    expect(userSituation({ ...base, completo: false }).label).toBe("Cadastro incompleto");
    expect(userSituation({ ...base, valendo: true, status: "trial" }).label).toBe("Em teste");
    expect(userSituation({ ...base, valendo: true, status: "active", cancela_no_fim: true }).label).toBe("Pagante (cancelando)");
    expect(userSituation({ ...base, usou_teste: true }).label).toBe("Grátis (teste usado)");
  });
});
