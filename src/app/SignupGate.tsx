// SPDX-License-Identifier: AGPL-3.0-only
// "Complete seu cadastro": quem entrou pelo Google (ou tem conta de antes) ainda não tem @, celular e
// nascimento. Sem isso o servidor não libera comunidade nem teste grátis, então o app pede uma vez,
// logo depois do login. Menor de 18 não passa (o servidor recusa também).

import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { Check, Loader2, LogOut } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { DetailsFields, EMPTY_DETAILS, TermsCheckbox, useHandleCheck, type DetailsDraft } from "@/features/settings/SignupFields";
import { BetaNotice } from "@/features/settings/Plans";
import { acceptCurrentTerms } from "@/lib/terms";
import { commands } from "@/lib/bindings";
import { emit } from "@/lib/bus";
import { forgetCloudAccess } from "@/lib/cloud";
import { completeSignup, detailsProblems, parseBirth, signupStatus, suggestHandle } from "@/lib/signup";
import { warn } from "@/lib/utils";

export function SignupGate({ signedIn, userId }: { signedIn: boolean; userId: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DetailsDraft>(EMPTY_DETAILS);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const handleState = useHandleCheck(open ? draft.handle : "");
  const problems = detailsProblems(draft);

  useEffect(() => {
    if (!signedIn) {
      setOpen(false);
      return;
    }
    let live = true;
    signupStatus().then(
      (s) => {
        if (!live || s.completo) return;
        const name = s.display_name && s.display_name !== "Concurseiro" ? s.display_name : "";
        setDraft({ ...EMPTY_DETAILS, name, handle: s.handle ?? suggestHandle(name) });
        setOpen(true);
      },
      (e) => warn("conferir o cadastro", e),
    );
    return () => {
      live = false;
    };
  }, [signedIn, userId]);

  async function save() {
    const birth = parseBirth(draft.birthText);
    if (!birth) return;
    setBusy(true);
    try {
      await completeSignup({ handle: draft.handle, phone: draft.phone, birth, name: draft.name });
      await acceptCurrentTerms().catch((e) => warn("aceitar os termos", e));
      emit("terms");
      setOpen(false);
      toast("Cadastro completo. Bem-vindo!", "success");
      emit("account");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      await commands.accountSignOut();
      forgetCloudAccess();
      setOpen(false);
      emit("account");
    } catch (e) {
      toastError(e);
    }
  }

  return (
    <Dialog.Root open={open}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          onEscapeKeyDown={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
          className="fixed top-1/2 left-1/2 z-50 max-h-[92vh] w-[min(520px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-background p-6 shadow-lift data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <div className="mb-5 flex items-center gap-4">
            <Mascot look="cap" scale={4} />
            <div className="space-y-1">
              <Dialog.Title className="font-semibold">Complete seu cadastro</Dialog.Title>
              <Dialog.Description className="text-sm text-muted-foreground">Falta pouco: escolha seu @ da comunidade, informe celular e nascimento e aceite os termos. É uma vez só.</Dialog.Description>
            </div>
          </div>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (agreed && problems.length === 0 && handleState !== "taken" && !busy) void save();
            }}
          >
            <DetailsFields value={draft} onChange={setDraft} disabled={busy} handleState={handleState} />
            {problems.length > 0 && draft.birthText.length === 10 && <p className="text-xs text-destructive">{problems[0]}</p>}
            <BetaNotice />
            <TermsCheckbox checked={agreed} onChange={setAgreed} disabled={busy} />
            <div className="flex items-center justify-between gap-3 pt-1">
              <Button type="button" variant="ghost" size="sm" onClick={() => void signOut()} disabled={busy}>
                <LogOut /> Sair da conta
              </Button>
              <Button type="submit" disabled={busy || !agreed || problems.length > 0 || handleState === "taken" || handleState === "checking"}>
                {busy ? <Loader2 className="animate-spin" /> : <Check />} Concluir
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
