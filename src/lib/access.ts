import { useEffect, useState } from "react";
import { commands } from "@/lib/bindings";
import { useAppEvent } from "@/lib/bus";
import { rest } from "@/lib/cloud";
import { warn } from "@/lib/utils";

/** Conta do Grifo Quest Cloud como o menu mostra. `available` falso = versão base (nada de conta). */
export type Account = {
  available: boolean;
  signedIn: boolean;
  email: string;
  /** Nome do perfil da comunidade; sem perfil (sem assinatura), a parte antes do @ do e-mail. */
  name: string;
  /** Para a cor das iniciais (estável por pessoa). */
  id: string;
  /** Foto do perfil da comunidade, se tiver. */
  photo: string | null;
  /** Conta logada: a Comunidade é livre no beta aberto (quem decide de verdade é o servidor). */
  community: boolean;
  /** Teste grátis ou plano valendo: libera a IA na nuvem e o backup. */
  cloud: boolean;
  /** Conta de admin (dev): mostra a tela Admin. */
  admin: boolean;
  /** Ainda pode ativar o teste grátis (uma vez por conta). */
  trialAvailable: boolean;
  /** Moedas que o período dá (barra de uso). */
  coinsPeriod: number;
  /** ISO: início e fim do período (teste ou mês pago). */
  periodStart: string | null;
  periodEnd: string | null;
  /** Plano ativo (escudeiro, forjador, ancestral). */
  plan: string | null;
  /** Teste grátis valendo. */
  trial: boolean;
  /** Moedas disponíveis da IA na nuvem (null = sem plano ou sem resposta do servidor). */
  coins: number | null;
};

export const NO_ACCOUNT: Account = {
  available: false,
  signedIn: false,
  email: "",
  name: "",
  id: "",
  photo: null,
  community: false,
  cloud: false,
  admin: false,
  trialAvailable: false,
  coinsPeriod: 0,
  periodStart: null,
  periodEnd: null,
  plan: null,
  trial: false,
  coins: null,
};

async function loadAccount(): Promise<Account> {
  const s = await commands.accountStatus();
  if (!s.available) return NO_ACCOUNT;
  const email = s.email ?? "";
  const base: Account = { ...NO_ACCOUNT, available: true, signedIn: s.signed_in, email, id: s.user_id ?? email, name: email.split("@")[0] ?? "" };
  if (!s.signed_in) return base;
  // beta aberto: qualquer conta logada usa a comunidade; a nuvem (IA, backup) pede teste ou plano
  let withPlan: Account = { ...base, community: true };
  try {
    const p = await commands.accountPlan();
    withPlan = {
      ...withPlan,
      cloud: p.active,
      plan: p.active ? p.plan : null,
      trial: p.active && p.trial,
      coins: p.active ? p.saldo_moedas : null,
      trialAvailable: p.trial_disponivel,
      coinsPeriod: p.moedas_periodo,
      periodStart: p.periodo_inicio,
      periodEnd: p.current_period_end,
    };
  } catch (e) {
    warn("conferir a assinatura", e);
  }
  try {
    withPlan.admin = (await rest<boolean>("rpc/is_admin", { method: "POST", body: {} })) === true;
  } catch (e) {
    warn("conferir admin", e);
  }
  if (!s.user_id) return withPlan;
  try {
    const rows = await rest<{ display_name: string; photo_url: string | null }[]>(`profiles?id=eq.${s.user_id}&select=display_name,photo_url`);
    const p = rows[0];
    return p ? { ...withPlan, name: p.display_name, photo: p.photo_url } : withPlan;
  } catch (e) {
    warn("ler o perfil", e);
    return withPlan;
  }
}

/** Estado da conta; reconfere quando alguém entra, sai ou muda o perfil (evento `account`). */
export function useAccount(): Account {
  const [account, setAccount] = useState<Account>(NO_ACCOUNT);
  const [tick, setTick] = useState(0);
  useAppEvent("account", () => setTick((t) => t + 1));
  // saldo novo a cada resposta da nuvem (o resto da conta não muda)
  useAppEvent("coins", (n) => setAccount((a) => (a.signedIn ? { ...a, coins: n } : a)));
  useEffect(() => {
    let live = true;
    loadAccount().then(
      (a) => {
        if (live) setAccount(a);
      },
      (e) => warn("ler a conta", e),
    );
    return () => {
      live = false;
    };
  }, [tick]);
  return account;
}
