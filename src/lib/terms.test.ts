// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { formatVersion, termsPrompt } from "./terms";

describe("aviso dos termos", () => {
  it("nada a pedir quando a versão em vigor já foi aceita", () => {
    expect(termsPrompt({ current: "2026-11-27", accepted: "2026-11-27", ok: true })).toBeNull();
  });

  it("primeira vez e versão nova têm textos diferentes", () => {
    expect(termsPrompt({ current: "2026-11-27", accepted: null, ok: false })?.title).toBe("Antes de usar a nuvem do Grifo");
    const updated = termsPrompt({ current: "2027-02-01", accepted: "2026-11-27", ok: false });
    expect(updated?.title).toBe("Atualizamos os termos e a privacidade");
    expect(updated?.body).toContain("01/02/2027");
  });

  it("data da versão", () => {
    expect(formatVersion("2026-11-27")).toBe("27/11/2026");
    expect(formatVersion("v2")).toBe("v2");
  });
});
