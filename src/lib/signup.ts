// SPDX-License-Identifier: AGPL-3.0-only
// Cadastro completo (@ da comunidade, celular, nascimento 18+) e senha forte. As regras daqui são só
// para a tela avisar cedo: quem decide é o servidor (`complete_signup`) e o Rust (`check_new_password`).

import { rest } from "@/lib/cloud";

// ---- senha ----

export type PasswordRule = { id: string; label: string; ok: boolean; required: boolean };

export function passwordRules(p: string): PasswordRule[] {
  return [
    { id: "len", label: "8 caracteres ou mais", ok: [...p].length >= 8, required: true },
    { id: "upper", label: "Letra maiúscula", ok: /\p{Lu}/u.test(p), required: true },
    { id: "lower", label: "Letra minúscula", ok: /\p{Ll}/u.test(p), required: true },
    { id: "digit", label: "Número", ok: /[0-9]/.test(p), required: true },
    { id: "symbol", label: "Símbolo (!, @, #…) deixa mais forte", ok: /[^\p{L}\p{N}\s]/u.test(p), required: false },
  ];
}

/** Senha aceita pelo cadastro (todas as obrigatórias e no máximo 72 bytes, o limite do bcrypt). */
export function passwordOk(p: string): boolean {
  return new TextEncoder().encode(p).length <= 72 && passwordRules(p).every((r) => r.ok || !r.required);
}

/** Força de 0 a 4 para a barrinha: regras cumpridas + bônus por comprimento. */
export function passwordStrength(p: string): 0 | 1 | 2 | 3 | 4 {
  if (!p) return 0;
  const met = passwordRules(p).filter((r) => r.ok).length; // 0–5
  const long = [...p].length >= 12 ? 1 : 0;
  const score = passwordOk(p) ? Math.min(4, met - 2 + long) : Math.min(1, met);
  return Math.max(score, 1) as 0 | 1 | 2 | 3 | 4;
}

export const STRENGTH_LABEL = ["", "Fraca", "Razoável", "Boa", "Forte"] as const;

// ---- @ da comunidade ----

/** O que a pessoa digita vira um @ válido: sem @, sem acento, minúsculas, só letras/números/_. */
export function normalizeHandle(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[\s.-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20);
}

export function handleOk(h: string): boolean {
  return /^[a-z0-9_]{3,20}$/.test(h) && !h.startsWith("grifo_");
}

/** Sugestão de @ a partir do nome ("Ana Souza" → "ana_souza"). */
export function suggestHandle(name: string): string {
  const h = normalizeHandle(name);
  return h.length >= 3 ? h : "";
}

// ---- celular ----

export function phoneDigits(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 13);
}

/** Máscara enquanto digita: (11) 98765-4321. Com 55 na frente, mantém o +55. */
export function formatPhone(raw: string): string {
  let d = phoneDigits(raw);
  let prefix = "";
  if (d.length > 11 && d.startsWith("55")) {
    prefix = "+55 ";
    d = d.slice(2);
  }
  if (d.length <= 2) return prefix + (d ? `(${d}` : "");
  const ddd = d.slice(0, 2);
  const rest = d.slice(2);
  const split = rest.length > 8 ? 5 : 4;
  return `${prefix}(${ddd}) ${rest.slice(0, split)}${rest.length > split ? `-${rest.slice(split)}` : ""}`;
}

/** Celular brasileiro: DDD + 8 ou 9 dígitos (com ou sem o 55). */
export function phoneOk(raw: string): boolean {
  const d = phoneDigits(raw);
  const local = d.length > 11 && d.startsWith("55") ? d.slice(2) : d;
  return /^[1-9][0-9][0-9]{8,9}$/.test(local);
}

// ---- nascimento ----

/** "dd/mm/aaaa" enquanto digita. */
export function formatBirth(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** "dd/mm/aaaa" → "aaaa-mm-dd" (null se não for uma data de verdade). */
export function parseBirth(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd)));
  if (d.getUTCFullYear() !== Number(yyyy) || d.getUTCMonth() !== Number(mm) - 1 || d.getUTCDate() !== Number(dd)) return null;
  if (Number(yyyy) < 1900) return null;
  return `${yyyy}-${mm}-${dd}`;
}

/** Idade completa em `today` (datas ISO). */
export function ageOn(birthIso: string, today: Date = new Date()): number {
  const [y, m, d] = birthIso.split("-").map(Number);
  let age = today.getFullYear() - y;
  const month = today.getMonth() + 1;
  if (month < m || (month === m && today.getDate() < d)) age -= 1;
  return age;
}

export const MIN_AGE = 18;

// ---- servidor ----

export type SignupStatus = { completo: boolean; handle: string | null; display_name: string | null };

export type SignupDetails = { handle: string; phone: string; birth: string; name: string };

export function signupStatus(): Promise<SignupStatus> {
  return rest<SignupStatus>("rpc/signup_status", { method: "POST", body: {} });
}

export function completeSignup(d: SignupDetails): Promise<SignupStatus> {
  return rest<SignupStatus>("rpc/complete_signup", {
    method: "POST",
    body: { p_handle: d.handle, p_phone: phoneDigits(d.phone), p_birth: d.birth, p_name: d.name.trim() || null },
  });
}

/** Problemas do formulário, na ordem em que aparecem (vazio = pode enviar). */
export function detailsProblems(d: { handle: string; phone: string; birthText: string }, today: Date = new Date()): string[] {
  const out: string[] = [];
  if (!handleOk(d.handle)) out.push("Escolha um @ de 3 a 20 letras, números ou _.");
  if (!phoneOk(d.phone)) out.push("Celular com DDD (ex.: (11) 98765-4321).");
  const birth = parseBirth(d.birthText);
  if (!birth) out.push("Data de nascimento no formato dd/mm/aaaa.");
  else if (ageOn(birth, today) < MIN_AGE) out.push(`O Grifo Quest é só para maiores de ${MIN_AGE} anos.`);
  return out;
}
