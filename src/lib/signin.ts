// SPDX-License-Identifier: AGPL-3.0-only
// Login em popup, de qualquer tela: `await requireSignIn("motivo")` devolve true se a pessoa já estava
// logada ou entrou agora, e false se fechou o popup. Recursos que exigem conta usam só isso.

import { commands } from "@/lib/bindings";
import { emit } from "@/lib/bus";

type Pending = { reason: string; resolve: (ok: boolean) => void };

let pending: Pending | null = null;
const listeners = new Set<(p: Pending | null) => void>();

function set(p: Pending | null) {
  pending = p;
  listeners.forEach((l) => l(p));
}

/** Pedido em aberto (o `SignInHost` mostra o popup enquanto houver um). */
export function currentSignIn(): Pending | null {
  return pending;
}

export function onSignInRequest(l: (p: Pending | null) => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Termina o pedido (entrou = true; fechou = false). */
export function finishSignIn(ok: boolean) {
  const p = pending;
  set(null);
  if (ok) emit("account");
  p?.resolve(ok);
}

export async function requireSignIn(reason = "Entre na sua conta do Grifo Quest para continuar."): Promise<boolean> {
  const s = await commands.accountStatus();
  if (!s.available) return false;
  if (s.signed_in) return true;
  // um pedido por vez: quem chega depois espera o mesmo popup
  if (pending) {
    const first = pending;
    return new Promise((resolve) => {
      const prev = first.resolve;
      first.resolve = (ok) => {
        prev(ok);
        resolve(ok);
      };
    });
  }
  return new Promise((resolve) => set({ reason, resolve }));
}
