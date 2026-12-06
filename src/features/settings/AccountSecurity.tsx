// SPDX-License-Identifier: AGPL-3.0-only
// Configurações → Conta: verificação em duas etapas (app autenticador), "Meus dados" (baixar tudo o que
// a nuvem guarda, corrigir celular e nascimento) e excluir a conta. Direitos do titular da LGPD (art. 18)
// dentro do app, sem precisar mandar e-mail.

import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { Download, KeyRound, Loader2, ShieldCheck, ShieldOff, Trash2, UserCog, X } from "lucide-react";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { commands, type MfaEnrollment, type Security } from "@/lib/bindings";
import { emit } from "@/lib/bus";
import { forgetCloudAccess, rest } from "@/lib/cloud";
import { completeSignup, detailsProblems, parseBirth, signupStatus, formatPhone } from "@/lib/signup";
import { cn, errorMessage, warn } from "@/lib/utils";
import { DetailsFields, EMPTY_DETAILS, useHandleCheck, type DetailsDraft } from "./SignupFields";

/** Só os 6 dígitos do autenticador. */
export function CodeInput({ value, onChange, disabled, id }: { value: string; onChange: (v: string) => void; disabled?: boolean; id?: string }) {
  return (
    <Input
      id={id}
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      placeholder="000000"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
      className="h-11 text-center font-mono text-lg tracking-[0.4em]"
    />
  );
}

function Card({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-soft">
      <h3 className="flex items-center gap-2 font-semibold">
        {icon} {title}
      </h3>
      {children}
    </section>
  );
}

/**
 * O Supabase devolve o QR como `data:image/svg+xml;utf-8,<svg …>` com o SVG cru: `#`, aspas e `<` sem
 * escape quebram a URL e o `<img>` não desenha. Reescreve o SVG codificado.
 */
export function qrSrc(qr: string): string {
  const comma = qr.indexOf(",");
  if (!qr.startsWith("data:image/svg+xml") || comma < 0 || qr.slice(0, comma).includes("base64")) return qr;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr.slice(comma + 1))}`;
}

// ---------------------------------------------------------------------------------------------
// Verificação em duas etapas
// ---------------------------------------------------------------------------------------------

export function TwoFactorCard() {
  const [sec, setSec] = useState<Security | null>(null);
  const [adminHint, setAdminHint] = useState(false);
  const [enroll, setEnroll] = useState<MfaEnrollment | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = () => {
    commands.accountSecurity().then(setSec, (e) => setError(errorMessage(e)));
    rest<boolean>("rpc/admin_needs_mfa", { method: "POST", body: {} }).then(setAdminHint, (e) => warn("conferir o admin", e));
  };
  useEffect(() => {
    load();
  }, []);

  async function start() {
    setBusy(true);
    try {
      setEnroll(await commands.accountMfaEnroll());
      setCode("");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!enroll) return;
    setBusy(true);
    try {
      const s = await commands.accountMfaVerify(enroll.factor_id, code);
      forgetCloudAccess();
      setSec(s);
      setEnroll(null);
      toast("Verificação em duas etapas ligada. Guarde o app autenticador com cuidado.", "success");
      emit("account");
      load();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (!sec?.factor_id) return;
    setBusy(true);
    try {
      const s = await commands.accountMfaDisable(sec.factor_id);
      forgetCloudAccess();
      setSec(s);
      toast("Verificação em duas etapas desligada.", "info");
      emit("account");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card icon={<KeyRound className="size-4 text-primary" />} title="Verificação em duas etapas">
      <p className="text-sm text-muted-foreground">
        Além da senha (ou do Google), o app pede um código de 6 dígitos do seu celular ao entrar. Funciona com o Google Authenticator, Microsoft Authenticator,
        2FAS ou outro app de códigos.
      </p>
      {adminHint && !sec?.enrolled && (
        <p className="rounded-xl bg-primary/10 px-4 py-3 text-sm">Sua conta é de administrador: o painel Admin só abre com a verificação em duas etapas ligada.</p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!sec && !error && <p className="text-sm text-muted-foreground">Conferindo…</p>}

      {sec?.enrolled && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary/60 px-4 py-3">
          <span className="flex items-center gap-2 text-sm">
            <ShieldCheck className="size-4 text-primary" /> Ligada neste login.
          </span>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => void disable()}>
            <ShieldOff /> Desligar
          </Button>
        </div>
      )}

      {sec && !sec.enrolled && !enroll && (
        <Button disabled={busy} onClick={() => void start()}>
          {busy ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Ligar a verificação em duas etapas
        </Button>
      )}

      {enroll && (
        <div className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-[auto_minmax(0,1fr)]">
          <img src={qrSrc(enroll.qr_svg)} alt="QR code para o app autenticador" className="size-40 rounded-lg bg-white p-2" />
          <div className="space-y-3 text-sm">
            <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
              <li>No app autenticador, toque em adicionar e leia o QR.</li>
              <li>
                Sem câmera? Digite a chave: <code className="break-all rounded bg-secondary px-1 font-mono text-xs text-foreground">{enroll.secret}</code>
              </li>
              <li>Digite o código de 6 dígitos que aparecer.</li>
            </ol>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.length === 6 && !busy) void confirm();
              }}
            >
              <CodeInput value={code} onChange={setCode} disabled={busy} />
              <Button type="submit" disabled={busy || code.length !== 6}>
                {busy ? <Loader2 className="animate-spin" /> : "Confirmar"}
              </Button>
            </form>
            <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => setEnroll(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Perdeu o celular? Escreva pela Ajuda com o e-mail da conta: a gente confere que é você e desliga.</p>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Meus dados: baixar, corrigir e excluir
// ---------------------------------------------------------------------------------------------

type Private = { phone: string; birth_date: string };

/** "2000-05-31" → "31/05/2000" (o formato do campo). */
function birthText(iso: string): string {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : "";
}

export function MyDataCard({ onDeleted }: { onDeleted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const path = await commands.accountExport();
      toast(`Seus dados foram salvos em ${path}`, "success");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card icon={<UserCog className="size-4 text-primary" />} title="Meus dados">
      <p className="text-sm text-muted-foreground">
        Tudo o que a nuvem guarda de você: baixe uma cópia, corrija o cadastro ou exclua a conta. Seus estudos ficam no seu PC e não saem daqui.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={busy} onClick={() => void download()}>
          {busy ? <Loader2 className="animate-spin" /> : <Download />} Baixar meus dados
        </Button>
        <Button variant="secondary" onClick={() => setEditing(true)}>
          <UserCog /> Corrigir cadastro
        </Button>
        <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleting(true)}>
          <Trash2 /> Excluir conta
        </Button>
      </div>
      <EditDetails open={editing} onClose={() => setEditing(false)} />
      <DeleteAccount open={deleting} onClose={() => setDeleting(false)} onDeleted={onDeleted} />
    </Card>
  );
}

function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[92vh] w-[min(520px,94vw)] -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-2xl border border-border bg-background p-6 shadow-lift">
          <Dialog.Title className="pr-8 font-semibold">{title}</Dialog.Title>
          {children}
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

/** Nome, @, celular e nascimento (o mesmo `complete_signup` do cadastro). */
function EditDetails({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState<DetailsDraft>(EMPTY_DETAILS);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const handleState = useHandleCheck(open ? draft.handle : "");
  const problems = detailsProblems(draft);

  useEffect(() => {
    if (!open) return;
    setLoaded(false);
    Promise.all([signupStatus(), rest<Private[]>("account_private?select=phone,birth_date")]).then(
      ([s, rows]) => {
        const p = rows[0];
        setDraft({
          name: s.display_name ?? "",
          handle: s.handle ?? "",
          phone: p ? formatPhone(p.phone) : "",
          birthText: p ? birthText(p.birth_date) : "",
        });
        setLoaded(true);
      },
      (e) => {
        toastError(e);
        onClose();
      },
    );
    // onClose muda a cada render do pai: só abrir recarrega
  }, [open]);

  async function save() {
    const birth = parseBirth(draft.birthText);
    if (!birth) return;
    setBusy(true);
    try {
      await completeSignup({ handle: draft.handle, phone: draft.phone, birth, name: draft.name });
      toast("Cadastro atualizado.", "success");
      emit("account");
      onClose();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Corrigir cadastro">
      {!loaded ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy && problems.length === 0 && handleState !== "taken") void save();
          }}
        >
          <DetailsFields value={draft} onChange={setDraft} disabled={busy} handleState={handleState} />
          {problems[0] && <p className="text-xs text-muted-foreground">{problems[0]}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy || problems.length > 0 || handleState === "taken"}>
              {busy && <Loader2 className="animate-spin" />} Salvar
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/** Excluir de verdade: digita EXCLUIR. Cancela a assinatura mensal, apaga fotos, backups e a conta. */
function DeleteAccount({ open, onClose, onDeleted }: { open: boolean; onClose: () => void; onDeleted: () => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setTyped("");
  }, [open]);

  async function run() {
    setBusy(true);
    try {
      await commands.accountDelete(typed.trim());
      forgetCloudAccess();
      emit("account");
      toast("Conta excluída. Seus estudos continuam neste PC.", "info");
      onClose();
      onDeleted();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  const ok = typed.trim() === "EXCLUIR";
  return (
    <Modal open={open} onClose={onClose} title="Excluir a conta do Grifo Quest Cloud?">
      <div className="space-y-2 text-sm text-muted-foreground">
        <p>Isto não tem volta. Vai embora da nuvem:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>perfil, foto, publicações, comentários, mensagens, amizades e comunidades que você criou;</li>
          <li>backups, moedas e o histórico de uso da IA;</li>
          <li>a assinatura mensal, que é cancelada no Mercado Pago (sem novas cobranças).</li>
        </ul>
        <p>
          Os registros de pagamento ficam guardados sem ligação com a conta, pelo prazo que a lei fiscal exige. Seus estudos neste PC (matérias, questões,
          flashcards) <strong className="text-foreground">não são apagados</strong>.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="delete-confirm">
          Para confirmar, digite <strong>EXCLUIR</strong>
        </Label>
        <Input id="delete-confirm" value={typed} disabled={busy} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={busy} onClick={onClose}>
          Cancelar
        </Button>
        <Button variant="destructive" disabled={busy || !ok} onClick={() => void run()} className={cn(!ok && "opacity-60")}>
          {busy ? <Loader2 className="animate-spin" /> : <Trash2 />} Excluir para sempre
        </Button>
      </div>
    </Modal>
  );
}
