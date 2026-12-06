// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { SignIn } from "@/features/settings/Account";
import { currentSignIn, finishSignIn, onSignInRequest } from "@/lib/signin";

/** Popup de login (montado uma vez no App). Abre por `requireSignIn()`; fechar devolve false. */
export function SignInHost() {
  const [req, setReq] = useState(currentSignIn);
  useEffect(() => {
    const stop = onSignInRequest(setReq);
    return () => {
      stop();
    };
  }, []);
  return (
    <Dialog.Root open={req !== null} onOpenChange={(o) => !o && finishSignIn(false)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[92vh] w-[min(520px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-background p-6 shadow-lift data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <Dialog.Title className="font-semibold">Entrar no Grifo Quest</Dialog.Title>
          <Dialog.Description className="mb-4 text-sm text-muted-foreground">{req?.reason}</Dialog.Description>
          <SignIn bare onDone={() => finishSignIn(true)} />
          <Dialog.Close
            aria-label="Fechar"
            className="absolute top-4 right-4 grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="size-4" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
