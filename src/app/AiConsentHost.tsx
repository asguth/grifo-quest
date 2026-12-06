// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from "react";
import { Dialog } from "radix-ui";
import { ShieldCheck, X } from "lucide-react";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { emit, useAppEvent } from "@/lib/bus";
import { setAiConsent } from "@/lib/consent";
import { openLegal } from "@/lib/legal";

/**
 * Pede a permissão para mandar os textos da IA na nuvem ao Google Gemini (nível gratuito). Abre pelo
 * aviso da nuvem (`consentimento_pendente`) ou por Configurações → IA (evento `ai_consent`). Nada é
 * marcado de antemão; "Agora não" não grava nada.
 */
export function AiConsentHost() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useAppEvent("ai_consent", () => setOpen(true));

  async function allow() {
    setBusy(true);
    try {
      await setAiConsent(true);
      emit("ai_consent_changed");
      toast("Pronto: a IA na nuvem do Grifo está liberada. Dá para retirar em Configurações → IA.", "success");
      setOpen(false);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(520px,94vw)] -translate-x-1/2 -translate-y-1/2 space-y-3 rounded-2xl border border-border bg-background p-6 shadow-lift">
          <Dialog.Title className="flex items-center gap-2 pr-8 font-semibold">
            <ShieldCheck className="size-4 text-primary" /> Permitir a IA na nuvem do Grifo?
          </Dialog.Title>
          <Dialog.Description asChild>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>
                No beta, a nuvem do Grifo usa o <strong className="text-foreground">nível gratuito do Google Gemini</strong>. Nele o Google pode usar o
                texto enviado e as respostas para melhorar os produtos dele, e pessoas podem revisar esse conteúdo. O envio é para os Estados Unidos.
              </p>
              <p>
                O que vai: o pedido de cada tarefa (tópico, questão, material, a sua dúvida, a sua fala na sala de aula). Não vão seus dados de conta.
                <strong className="text-foreground"> Não escreva dados pessoais</strong> (nome completo, CPF, saúde, dados de outras pessoas) nas
                dúvidas e falas.
              </p>
              <p>Sem permitir, o resto do app funciona igual: use o Ollama no seu PC ou a sua própria IA. Você pode retirar a permissão quando quiser em Configurações → IA.</p>
            </div>
          </Dialog.Description>
          <button type="button" className="text-sm text-primary hover:underline" onClick={() => openLegal("privacidade")}>
            Política de privacidade
          </button>
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Agora não
            </Button>
            <Button disabled={busy} onClick={() => void allow()}>
              Permitir
            </Button>
          </div>
          <Dialog.Close
            aria-label="Fechar"
            className="absolute top-3 right-3 grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="size-4" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
