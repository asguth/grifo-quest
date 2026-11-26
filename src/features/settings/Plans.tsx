// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from "react";
import { Crown, Loader2, ShieldCheck } from "lucide-react";
import { openLink } from "@/components/ExternalLink";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Plan } from "@/lib/bindings";
import { formatCoins } from "@/lib/cloudAi";
import { formatDate } from "@/lib/format";
import { useWindowFocus } from "@/lib/hooks";
import { CANCEL_REASONS, cancelSubscription, planNote, plansForSale, priceLabel, startCheckout, type PlanForSale } from "@/lib/plans";
import { cn, warn } from "@/lib/utils";

/**
 * Planos à venda (preço e vagas do servidor). "Assinar" abre o pagamento do Mercado Pago no navegador;
 * quando a pessoa volta para o app, `onChanged` reconfere o plano.
 */
export function PlanCards({ onChanged, highlight }: { onChanged: () => void; highlight?: string | null }) {
  const [plans, setPlans] = useState<PlanForSale[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    plansForSale().then(setPlans, (e) => (setPlans([]), warn("planos à venda", e)));
  }, []);
  // voltou do navegador depois de pagar: o webhook já pode ter ativado
  useWindowFocus((focused) => {
    if (focused && waiting) {
      setWaiting(false);
      onChanged();
    }
  });

  async function buy(id: string) {
    setBusy(id);
    try {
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

  if (!plans) return <Loader2 className="size-5 animate-spin text-muted-foreground" />;
  if (plans.length === 0) return null;
  return (
    <section className="space-y-3">
      <div className="grid gap-3 @lg:grid-cols-3">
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
              <p className="text-sm text-muted-foreground">{formatCoins(p.moedas_mes)} por mês de IA na nuvem, backup e comunidade.</p>
              <p className="text-xs text-muted-foreground">{planNote(p)}</p>
              <Button className="mt-auto" disabled={!!busy} onClick={() => void buy(p.id)}>
                {busy === p.id && <Loader2 className="animate-spin" />} Assinar
              </Button>
            </div>
          );
        })}
      </div>
      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
        Garantia de 7 dias: se desistir em até 7 dias da compra, devolvemos o valor (direito de arrependimento). Peça em contato@grifoquest.com.br.
        Pagamento pelo Mercado Pago; o Grifo Quest não vê os dados do seu cartão.
      </p>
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
