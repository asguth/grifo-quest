// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { inviteMessage, looksLikeInvite, normalizeInvite } from "./invite";

describe("convite do beta", () => {
  it("aceita o código do jeito que a pessoa colar", () => {
    expect(normalizeInvite("grifo-ab2d-ef3h")).toBe("GRIFO-AB2D-EF3H");
    expect(normalizeInvite(" GRIFO AB2D EF3H ")).toBe("GRIFO-AB2D-EF3H");
    expect(normalizeInvite("ab2def3h")).toBe("GRIFO-AB2D-EF3H");
    expect(normalizeInvite("")).toBe("");
    expect(looksLikeInvite(normalizeInvite("ab2def3h"))).toBe(true);
    expect(looksLikeInvite("xyz")).toBe(false);
  });

  it("mensagem para cada resposta do servidor", () => {
    expect(inviteMessage("ok").good).toBe(true);
    expect(inviteMessage("ok").text).toContain("14 dias");
    expect(inviteMessage("usado").good).toBe(false);
    expect(inviteMessage("invalido").text).toContain("não encontrado");
  });
});
