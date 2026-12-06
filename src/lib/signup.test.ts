// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cloud", () => ({ rest: vi.fn() }));

const { ageOn, detailsProblems, formatBirth, formatPhone, handleOk, normalizeHandle, parseBirth, passwordOk, passwordStrength, phoneOk, suggestHandle } = await import("./signup");

describe("senha forte", () => {
  it("exige 8+, maiúscula, minúscula e número; símbolo só fortalece", () => {
    expect(passwordOk("Abc12345")).toBe(true);
    for (const bad of ["Abc1234", "abc12345", "ABC12345", "Abcdefgh", "Aa1".repeat(30)]) expect(passwordOk(bad), bad).toBe(false);
    expect(passwordStrength("")).toBe(0);
    expect(passwordStrength("abc")).toBe(1);
    expect(passwordStrength("Abc12345")).toBe(2);
    expect(passwordStrength("Abc12345!")).toBe(3);
    expect(passwordStrength("Abc12345!xyz")).toBe(4);
  });
});

describe("@ da comunidade", () => {
  it("limpa o que a pessoa digita", () => {
    expect(normalizeHandle("@João.Silva")).toBe("joao_silva");
    expect(normalizeHandle("Ana Souza!!")).toBe("ana_souza");
    expect(suggestHandle("Jo")).toBe("");
    expect(handleOk("ana")).toBe(true);
    expect(handleOk("an")).toBe(false);
    expect(handleOk("grifo_123abc")).toBe(false);
  });
});

describe("celular e nascimento", () => {
  it("máscara e validação do celular", () => {
    expect(formatPhone("11987654321")).toBe("(11) 98765-4321");
    expect(formatPhone("1133334444")).toBe("(11) 3333-4444");
    expect(formatPhone("5511987654321")).toBe("+55 (11) 98765-4321");
    expect(phoneOk("(11) 98765-4321")).toBe(true);
    expect(phoneOk("+55 (11) 98765-4321")).toBe(true);
    expect(phoneOk("98765-4321")).toBe(false);
  });

  it("data de nascimento e idade mínima", () => {
    expect(formatBirth("10051995")).toBe("10/05/1995");
    expect(parseBirth("10/05/1995")).toBe("1995-05-10");
    expect(parseBirth("31/02/2000")).toBe(null);
    const today = new Date(2026, 10, 30);
    expect(ageOn("2008-11-30", today)).toBe(18);
    expect(ageOn("2008-12-01", today)).toBe(17);
    expect(detailsProblems({ handle: "ana", phone: "11987654321", birthText: "01/12/2008" }, today)).toEqual(["O Grifo Quest é só para maiores de 18 anos."]);
    expect(detailsProblems({ handle: "ana", phone: "11987654321", birthText: "30/11/2008" }, today)).toEqual([]);
  });
});
