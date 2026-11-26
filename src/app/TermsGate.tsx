// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ExternalLink as LinkIcon, X } from "lucide-react";
import { openLink } from "@/components/ExternalLink";
import { Mascot } from "@/components/Mascot";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/lib/access";
import { useAppEvent } from "@/lib/bus";
import { spring } from "@/lib/motion";
import { acceptCurrentTerms, PRIVACY_URL, TERMS_URL, termsPrompt, termsStatus, type TermsStatus } from "@/lib/terms";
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
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[95] flex justify-center px-4">
      <AnimatePresence>
        {prompt && (
          <motion.div
            role="dialog"
            aria-labelledby="terms-title"
            initial={{ y: -80, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -40, opacity: 0, transition: { duration: 0.15 } }}
            transition={spring.bouncy}
            className="pointer-events-auto relative flex w-full max-w-xl items-start gap-3 rounded-2xl border border-border bg-card/95 p-4 pr-11 shadow-lift backdrop-blur-xl"
          >
            <Mascot look="cap" scale={3} />
            <div className="min-w-0 flex-1 space-y-2">
              <p id="terms-title" className="font-semibold leading-snug">
                {prompt.title}
              </p>
              <p className="text-sm text-muted-foreground">{prompt.body}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <button className="inline-flex items-center gap-1 text-primary hover:underline" onClick={() => void openLink(TERMS_URL)}>
                  Termos de uso <LinkIcon className="size-3.5" />
                </button>
                <button className="inline-flex items-center gap-1 text-primary hover:underline" onClick={() => void openLink(PRIVACY_URL)}>
                  Política de privacidade <LinkIcon className="size-3.5" />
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
