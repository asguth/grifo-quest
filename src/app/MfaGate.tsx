// SPDX-License-Identifier: AGPL-3.0-only
// Conta com verificação em duas etapas: depois de entrar (senha ou Google), o app pede o código do
// autenticador antes de seguir. A sessão passa a aal2; sem o código, dá para sair e usar o app sem conta.

import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { KeyRound, Loader2, LogOut } from "lucide-react";
import { toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { CodeInput } from "@/features/settings/AccountSecurity";
import { commands } from "@/lib/bindings";
import { emit } from "@/lib/bus";
import { forgetCloudAccess } from "@/lib/cloud";
import { warn } from "@/lib/utils";

export function MfaGate({ signedIn, userId }: { signedIn: boolean; userId: string }) {
  const [factor, setFactor] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!signedIn) {
      setFactor(null);
      return;
    }
    let live = true;
    commands.accountSecurity().then(
      (s) => {
        if (live) setFactor(s.needs_code ? (s.factor_id ?? null) : null);
      },
      (e) => warn("conferir a verificação em duas etapas", e),
    );
    return () => {
      live = false;
    };
  }, [signedIn, userId]);

  async function verify() {
    if (!factor) return;
    setBusy(true);
    try {
      await commands.accountMfaVerify(factor, code);
      forgetCloudAccess();
      setFactor(null);
      setCode("");
      emit("account");
    } catch (e) {
      toastError(e);
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      await commands.accountSignOut();
      forgetCloudAccess();
      setFactor(null);
      emit("account");
    } catch (e) {
      toastError(e);
    }
  }

  return (
    <Dialog.Root open={factor !== null}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Content
          onEscapeKeyDown={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
          className="fixed top-1/2 left-1/2 z-50 w-[min(420px,94vw)] -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-2xl border border-border bg-background p-6 shadow-lift"
        >
          <Dialog.Title className="flex items-center gap-2 font-semibold">
            <KeyRound className="size-4 text-primary" /> Código do autenticador
          </Dialog.Title>
          <Dialog.Description className="text-sm text-muted-foreground">
            Sua conta tem verificação em duas etapas. Abra o app autenticador no celular e digite o código de 6 dígitos do Grifo Quest.
          </Dialog.Description>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.length === 6 && !busy) void verify();
            }}
          >
            <CodeInput value={code} onChange={setCode} disabled={busy} />
            <Button type="submit" className="h-10 w-full" disabled={busy || code.length !== 6}>
              {busy && <Loader2 className="animate-spin" />} Confirmar
            </Button>
          </form>
          <Button variant="ghost" size="sm" className="w-full" disabled={busy} onClick={() => void signOut()}>
            <LogOut /> Sair da conta
          </Button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
