// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FileText, X } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/lib/access";
import { useAppEvent } from "@/lib/bus";
import { spring } from "@/lib/motion";
import { openLegal } from "@/lib/legal";
import { acceptCurrentTerms, termsPrompt, termsStatus, type TermsStatus } from "@/lib/terms";
import { warn } from "@/lib/utils";

/**
 * Pede o aceite dos termos e da privacidade a quem está logado e ainda não aceitou a versão em vigor
 * (contas antigas aceitam aqui, no próximo login). "Agora não" fecha até o app reabrir; a IA na
 * nuvem continua recusando sem aceite e o aviso dela reabre esta faixa (evento `terms`).
 */
export function TermsGate() {
  const account = useAccount();
  const [status, setStatus] = useState<TermsStatus | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  useAppEvent("terms", () => {
    setDismissed(false);
    setTick((t) => t + 1);
  });

  useEffect(() => {
    if (!account.available || !account.signedIn) {
      setStatus(null);
      return;
    }
    let live = true;
    termsStatus().then(
      (s) => {
        if (live) setStatus(s);
      },
      (e) => warn("conferir os termos", e),
    );
    return () => {
      live = false;
    };
  }, [account.available, account.signedIn, account.id, tick]);

  const prompt = status && !dismissed ? termsPrompt(status) : null;

  async function accept() {
    setBusy(true);
    try {
      setStatus(await acceptCurrentTerms());
      toast("Obrigado! Termos aceitos.", "success");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    // dentro da coluna de conteúdo (App): mesma largura das telas, acima delas
    <div className="relative z-10">
      <AnimatePresence>
        {prompt && (
          <motion.div
            role="dialog"
            aria-labelledby="terms-title"
            initial={{ y: -16, opacity: 0, height: 0 }}
            animate={{ y: 0, opacity: 1, height: "auto" }}
            exit={{ y: -12, opacity: 0, height: 0, transition: { duration: 0.15 } }}
            transition={spring.soft}
            className="mb-4 overflow-hidden"
          >
            <div className="relative flex w-full items-start gap-4 rounded-2xl border border-border bg-card/95 p-5 pr-12 shadow-lift backdrop-blur-xl"
          >
            <Mascot look="cap" scale={3} />
            <div className="min-w-0 flex-1 space-y-2">
              <p id="terms-title" className="font-semibold leading-snug">
                {prompt.title}
              </p>
              <p className="text-sm text-muted-foreground">{prompt.body}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <button className="inline-flex items-center gap-1 text-primary hover:underline" onClick={() => openLegal("termos")}>
                  Termos de uso <FileText className="size-3.5" />
                </button>
                <button className="inline-flex items-center gap-1 text-primary hover:underline" onClick={() => openLegal("privacidade")}>
                  Política de privacidade <FileText className="size-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" disabled={busy} onClick={() => void accept()}>
                  Li e aceito
                </Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDismissed(true)}>
                  Agora não
                </Button>
              </div>
            </div>
            <button
              onClick={() => setDismissed(true)}
              aria-label="Fechar"
              className="absolute top-3 right-3 grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="size-4" />
            </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
