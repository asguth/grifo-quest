// SPDX-License-Identifier: AGPL-3.0-only
import { useCallback, useState } from "react";
import { Crown, FlaskConical, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { openLink } from "@/components/ExternalLink";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Plan } from "@/lib/bindings";
import { formatCoins } from "@/lib/cloudAi";
import { formatDate } from "@/lib/format";
import { useWindowFocus } from "@/lib/hooks";
import { FunctionError } from "@/lib/cloud";
import { CANCEL_REASONS, cancelSubscription, planNote, prepareCard, priceLabel, startCheckout, trialDays, useOffer, type CardCheckout as CardOffer } from "@/lib/plans";
import { requireSignIn } from "@/lib/signin";
import { CardCheckout } from "./CardCheckout";
import { startTrial } from "./TrialOffer";
import { cn } from "@/lib/utils";

/** Aviso do beta (texto do servidor: muda sem versão nova). */
export function BetaNotice({ className }: { className?: string }) {
  const offer = useOffer();
  if (!offer?.aviso_beta) return null;
  return (
    <p className={cn("flex items-start gap-2 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-3 py-2.5 text-xs text-muted-foreground", className)}>
      <FlaskConical className="mt-0.5 size-4 shrink-0 text-primary" />
      <span>{offer.aviso_beta}</span>
    </p>
  );
}

/**
 * Teste grátis + planos à venda (números do servidor, também sem conta). Sem conta, os botões abrem o
 * login antes. "Assinar" no mensal abre o formulário de cartão aqui mesmo (`CardCheckout`, sem conta no
 * Mercado Pago); pagamento único (ou servidor sem chave pública) abre o Mercado Pago no navegador e,
 * quando a pessoa volta para o app, `onChanged` reconfere o plano.
 */
export function PlanCards({ onChanged, highlight, signedIn = true, showTrial = false }: { onChanged: () => void; highlight?: string | null; signedIn?: boolean; showTrial?: boolean }) {
  const offer = useOffer();
  const [busy, setBusy] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [card, setCard] = useState<{ id: string; name: string; offer: CardOffer } | null>(null);
  // assinou no cartão: o plano ativa quando o webhook da 1ª cobrança chega (segundos a minutos)
  const subscribed = useCallback(() => {
    onChanged();
    for (const s of [15, 45, 120, 300]) window.setTimeout(onChanged, s * 1000);
  }, [onChanged]);
  // voltou do navegador depois de pagar: o webhook já pode ter ativado
  useWindowFocus((focused) => {
    if (focused && waiting) {
      setWaiting(false);
      onChanged();
    }
  });

  /** Sem conta: abre o login; devolve se pode seguir. */
  async function account(reason: string): Promise<boolean> {
    if (signedIn) return true;
    const ok = await requireSignIn(reason);
    if (ok) onChanged();
    return ok;
  }

  async function buy(id: string, name: string, monthly: boolean) {
    if (!(await account("Entre ou crie sua conta para assinar."))) return;
    setBusy(id);
    try {
      if (monthly) {
        try {
          setCard({ id, name, offer: await prepareCard(id) });
          return;
        } catch (e) {
          // servidor ainda sem chave pública: segue pelo Mercado Pago no navegador
          if (!(e instanceof FunctionError && e.code === "cartao_indisponivel")) throw e;
        }
      }
      const { url } = await startCheckout(id);
      await openLink(url);
      setWaiting(true);
      toast("Termine o pagamento no navegador. Quando voltar, o app confere o seu plano.", "info");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  }

  async function trial() {
    if (!(await account("Crie sua conta (ou entre) para ativar o teste grátis."))) return;
    setBusy("trial");
    try {
      if (await startTrial()) onChanged();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  }

  if (!offer) return <Loader2 className="size-5 animate-spin text-muted-foreground" />;
  const plans = offer.planos;
  if (plans.length === 0 && !showTrial) return null;
  return (
    <section className="space-y-3">
      <BetaNotice />
      <div className="grid gap-3 @lg:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">
        {showTrial && (
          <div className="flex flex-col gap-2 rounded-2xl border border-primary/50 bg-card p-5 shadow-soft">
            <p className="flex items-center gap-2 font-semibold">
              <Sparkles className="size-4 text-primary" /> Teste grátis
            </p>
            <p className="tabular text-xl font-semibold">{trialDays(offer)}</p>
            <p className="text-sm text-muted-foreground">{formatCoins(offer.teste_moedas)} de IA na nuvem e backup dos estudos. Sem cartão.</p>
            <p className="text-xs text-muted-foreground">Uma vez por conta. Não renova sozinho: no fim, você escolhe se assina.</p>
            <Button className="mt-auto" disabled={!!busy} onClick={() => void trial()}>
              {busy === "trial" && <Loader2 className="animate-spin" />} {signedIn ? "Ativar teste grátis" : "Começar grátis"}
            </Button>
          </div>
        )}
        {plans.map((p) => {
          const founder = p.periodo === "fundador";
          return (
            <div
              key={p.id}
              className={cn(
                "flex flex-col gap-2 rounded-2xl border bg-card p-5 shadow-soft",
                founder ? "border-[oklch(0.8_0.14_90/0.55)]" : "border-border",
                highlight === p.id && "ring-2 ring-primary",
              )}
            >
              <p className="flex items-center gap-2 font-semibold">
                {founder && <Crown className="size-4 text-[oklch(0.8_0.14_90)]" />}
                {p.nome}
              </p>
              <p className="tabular text-xl font-semibold">{priceLabel(p)}</p>
              <p className="text-sm text-muted-foreground">{formatCoins(p.moedas_mes)} por mês de IA na nuvem e backup. A comunidade é grátis para todos.</p>
              <p className="text-xs text-muted-foreground">{planNote(p)}</p>
              <Button className="mt-auto" variant={showTrial ? "secondary" : "default"} disabled={!!busy || !!card} onClick={() => void buy(p.id, p.nome, p.periodo === "mensal")}>
                {busy === p.id && <Loader2 className="animate-spin" />} Assinar
              </Button>
            </div>
          );
        })}
      </div>
      {card && <CardCheckout planId={card.id} planName={card.name} offer={card.offer} onDone={subscribed} onClose={() => setCard(null)} />}
      {plans.length > 0 && (
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          Garantia de 7 dias: se desistir em até 7 dias da compra, devolvemos o valor (direito de arrependimento). Peça em contato@grifoquest.com.br.
          Pagamento pelo Mercado Pago; o Grifo Quest não vê os dados do seu cartão.
        </p>
      )}
    </section>
  );
}

/** Cancelar: pergunta o motivo (nada obrigatório) e mantém o acesso até o fim do período pago. */
export function CancelPlan({ plan, onChanged }: { plan: Plan; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [motivo, setMotivo] = useState("outro");
  const [texto, setTexto] = useState("");
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      const r = await cancelSubscription(motivo, texto);
      toast(`Assinatura cancelada. Seu acesso continua até ${formatDate(r.ate ?? plan.current_period_end)}.`, "success");
      setOpen(false);
      onChanged();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setOpen(true)}>
        Cancelar assinatura
      </Button>
    );
  }
  return (
    <div className="space-y-3 rounded-xl border border-border p-4">
      <p className="text-sm font-medium">Que pena! Conta pra gente o motivo? (opcional)</p>
      <div className="flex flex-wrap gap-2">
        {CANCEL_REASONS.map((r) => (
          <Button key={r.id} size="sm" variant={motivo === r.id ? "default" : "secondary"} onClick={() => setMotivo(r.id)}>
            {r.label}
          </Button>
        ))}
      </div>
      <Textarea placeholder="Quer contar mais? (opcional)" maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} />
      <p className="text-xs text-muted-foreground">
        Nada é cobrado de novo. Você continua com a IA na nuvem, o backup e a comunidade até {formatDate(plan.current_period_end)}.
      </p>
      <div className="flex gap-2">
        <Button variant="destructive" size="sm" disabled={busy} onClick={() => void confirm()}>
          {busy && <Loader2 className="animate-spin" />} Confirmar cancelamento
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => setOpen(false)}>
          Voltar
        </Button>
      </div>
    </div>
  );
}
