// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { restoreWarnings } from "./cloudBackup";

describe("avisos antes de restaurar", () => {
  const base = { device: "PC-SALA", other_device: false, older_than_local: false, newer_schema: false };

  it("nada a avisar no mesmo PC com backup recente", () => {
    expect(restoreWarnings(base)).toEqual([]);
  });

  it("outro PC, mais antigo e versão mais nova, nessa ordem de gravidade", () => {
    const w = restoreWarnings({ ...base, other_device: true, older_than_local: true, newer_schema: true });
    expect(w).toHaveLength(3);
    expect(w[0]).toContain("versão mais nova");
    expect(w[1]).toContain("PC-SALA");
    expect(w[2]).toContain("se perde");
  });
});
