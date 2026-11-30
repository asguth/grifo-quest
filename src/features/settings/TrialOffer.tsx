// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from "react";
import { Cloud, Loader2, Sparkles, Users } from "lucide-react";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { emit } from "@/lib/bus";
import { rest } from "@/lib/cloud";

type StartTrial = "ok" | "ja_usou" | "ja_assinante" | "sem_conta";

const MESSAGES: Record<StartTrial, string> = {
  ok: "Pronto! Seus 7 dias grátis começaram: 1.500 moedas para a IA na nuvem e backup liberado.",
  ja_usou: "Sua conta já usou o teste grátis. Para continuar com a IA na nuvem, assine o Escudeiro.",
  ja_assinante: "Você já tem um plano valendo.",
  sem_conta: "Entre na sua conta para ativar o teste.",
};

/** Ativa o teste grátis (uma vez por conta; quem decide é o servidor). Devolve se ativou. */
export async function startTrial(): Promise<boolean> {
  const r = await rest<StartTrial>("rpc/start_trial", { method: "POST", body: {} });
  toast(MESSAGES[r] ?? "Não deu para ativar o teste.", r === "ok" ? "success" : "info");
  if (r === "ok") emit("account");
  return r === "ok";
}

/**
 * Oferta do teste grátis (7 dias, 1.500 moedas). `compact` para dentro de popups pequenos.
 * A comunidade já é livre para qualquer conta; o teste libera a IA na nuvem e o backup.
 */
export function TrialOffer({ onDone, onLater, compact }: { onDone?: () => void; onLater?: () => void; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try {
      if (await startTrial()) onDone?.();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      {!compact && (
        <ul className="grid gap-3 text-sm @md:grid-cols-2">
          <li className="flex gap-3 rounded-xl bg-secondary/60 p-3">
            <Users className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>
              <b>Comunidade liberada</b>
              <span className="block text-muted-foreground">Mural, fóruns, amigos e mensagens, grátis para qualquer conta.</span>
            </span>
          </li>
          <li className="flex gap-3 rounded-xl bg-secondary/60 p-3">
            <Cloud className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>
              <b>7 dias grátis da nuvem</b>
              <span className="block text-muted-foreground">IA na nuvem com 1.500 moedas (sem placa de vídeo) e backup dos estudos. Sem cartão.</span>
            </span>
          </li>
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={busy} onClick={() => void go()}>
          {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} Ativar meus 7 dias grátis
        </Button>
        {onLater && (
          <Button variant="ghost" disabled={busy} onClick={onLater}>
            Agora não
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Uma vez por conta. Depois do teste, a IA na nuvem e o backup seguem com o Escudeiro (R$ 19,90/mês).</p>
    </div>
  );
}
