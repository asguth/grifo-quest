// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { adminAlerts, downloadsByRelease, pct } from "./adminMetrics";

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
