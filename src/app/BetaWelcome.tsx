// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { TrialOffer } from "@/features/settings/TrialOffer";
import { BetaNotice } from "@/features/settings/Plans";
import { useAccount } from "@/lib/access";
import { getPref, setPref } from "@/lib/prefs";
import { warn } from "@/lib/utils";

/**
 * Boas-vindas do beta: depois de entrar, quem ainda pode ativar o teste grátis vê uma vez o que a
 * conta libera (comunidade grátis) e a oferta dos 7 dias da nuvem. "Agora não" não volta a aparecer;
 * a oferta continua em Configurações → Conta e no aviso da IA na nuvem.
 */
export function BetaWelcome() {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!account.signedIn || !account.trialAvailable || account.cloud) {
      setOpen(false);
      return;
    }
    let live = true;
    getPref("beta_welcome").then(
      (v) => {
        if (live && v !== "on") setOpen(true);
      },
      (e) => warn("boas-vindas do beta", e),
    );
    return () => {
      live = false;
    };
  }, [account.signedIn, account.trialAvailable, account.cloud]);

  const close = () => {
    setOpen(false);
    setPref("beta_welcome", "on").catch((e) => warn("salvar boas-vindas", e));
  };

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="@container fixed top-1/2 left-1/2 z-50 w-[min(620px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-background p-7 shadow-lift data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <div className="mb-5 flex items-center gap-4">
            <Mascot look="crown" scale={4} />
            <div>
              <Dialog.Title className="text-lg font-semibold">Bem-vindo ao beta do Grifo Quest Cloud!</Dialog.Title>
              <Dialog.Description className="text-sm text-muted-foreground">Sua conta já está pronta. Veja o que ela libera:</Dialog.Description>
            </div>
          </div>
          <BetaNotice className="mb-4" />
          <TrialOffer onDone={close} onLater={close} />
          <Dialog.Close aria-label="Fechar" className="absolute top-4 right-4 grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground">
            <X className="size-4" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
