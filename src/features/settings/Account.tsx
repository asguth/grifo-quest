import { useEffect, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { CloudUpload, Loader2, LogIn, LogOut, Palette, ShieldCheck, Sparkles, UserPlus, Users } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { PersonPhoto } from "@/components/PersonPhoto";
import { TierBadge } from "@/components/TierBadge";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { commands, type AccountStatus, type CloudBackup, type CoinUse, type Plan } from "@/lib/bindings";
import { emit, useAppEvent } from "@/lib/bus";
import { formatCoins } from "@/lib/cloudAi";
import { forgetCloudAccess } from "@/lib/cloud";
import { ago, formatDate } from "@/lib/format";
import { getFlag, saveFlag } from "@/lib/prefs";
import { useAccount } from "@/lib/access";
import { acceptCurrentTerms } from "@/lib/terms";
import { requireSignIn } from "@/lib/signin";
import { Segmented } from "@/components/Segmented";
import { backupDate, CloudRestoreList } from "./CloudRestore";
import { CancelPlan, PlanCards } from "./Plans";
import { needsRenewal, showPlans } from "@/lib/plans";
import { breathe } from "@/lib/motion";
import { cn, errorMessage, warn } from "@/lib/utils";
import { completeSignup, detailsProblems, parseBirth, passwordOk } from "@/lib/signup";
import { DetailsFields, EMPTY_DETAILS, PasswordInput, PasswordMeter, TermsCheckbox, useHandleCheck, type DetailsDraft } from "./SignupFields";
import { BetaNotice } from "./Plans";
import { CodeInput, MyDataCard, TwoFactorCard } from "./AccountSecurity";

/** Este build tem a nuvem? (a versão base responde que não e a aba Conta nem aparece) */
export function useCloudAvailable(): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    commands.accountStatus().then((s) => setAvailable(s.available), (e) => warn("ler a conta", e));
  }, []);
  return available;
}

/** Avisa o resto do app (menu, Comunidade) que a conta mudou. */
function accountChanged() {
  forgetCloudAccess();
  emit("account");
}

/** Configurações → Conta: entrar e ver a assinatura do Grifo Quest Cloud. */
export function Account() {
  const [status, setStatus] = useState<AccountStatus | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [planError, setPlanError] = useState("");
  const account = useAccount();

  const load = async () => {
    const s = await commands.accountStatus();
    setStatus(s);
    setPlan(null);
    setPlanError("");
    if (s.signed_in) commands.accountPlan().then(setPlan, (e) => setPlanError(errorMessage(e)));
  };
  useEffect(() => {
    load().catch(toastError);
  }, []);
  /** Depois de assinar ou cancelar: reconfere o plano e avisa o resto do app (menu, selo). */
  const reload = () => {
    accountChanged();
    load().catch(toastError);
  };

  if (!status) return null;
  if (!status.signed_in) {
    return (
      <section className="space-y-6 rounded-2xl border border-border bg-card p-7 shadow-soft">
        <div className="flex flex-col items-center gap-3 text-center">
          <motion.div {...breathe}>
            <Mascot look="crown" scale={5} />
          </motion.div>
          <div className="max-w-md space-y-1">
            <h2 className="retro text-xs text-primary">Grifo Quest Cloud</h2>
            <p className="text-sm text-muted-foreground">
              Entre ou crie sua conta para usar a IA na nuvem, o backup e a comunidade. É opcional: sem conta, o app funciona igual no seu PC.
            </p>

          </div>
          <Button
            size="lg"
            onClick={() => {
              void requireSignIn("Entre ou crie sua conta do Grifo Quest.").then((ok) => {
                if (ok) {
                  accountChanged();
                  void load().then(() => toast("Bem-vindo ao Grifo Quest Cloud!", "success"));
                }
              });
            }}
          >
            <LogIn /> Entrar ou criar conta
          </Button>
        </div>
        <Perks />
        <PlanCards signedIn={false} showTrial onChanged={reload} />
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <section className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-soft">
        <div className="flex flex-wrap items-center gap-4">
          <PersonPhoto p={{ id: account.id || status.email || "", display_name: account.name || status.email || "?", photo_url: account.photo }} size={64} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              <span className="truncate">{account.name || status.email}</span>
              <TierBadge plan={plan?.active ? plan.plan : null} />
            </p>
            <p className="truncate text-sm text-muted-foreground">{status.email}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              commands.accountSignOut().then(() => {
                accountChanged();
                return load();
              }, toastError);
            }}
          >
            <LogOut /> Sair
          </Button>
        </div>
        <p className={cn("rounded-xl px-4 py-3 text-sm", planError ? "bg-destructive/10 text-destructive" : "bg-secondary/60")}>
          {planError
            ? planError
            : !plan
              ? "Conferindo a assinatura…"
              : plan.active
                ? planStatusText(plan)
                : "Sem assinatura ativa. Seus estudos continuam no seu PC como sempre."}
        </p>
        {plan && needsRenewal({ active: plan.active, pagamento_unico: plan.pagamento_unico ?? false, cancela_no_fim: plan.cancela_no_fim ?? false, current_period_end: plan.current_period_end ?? null }) && (
          <p className="rounded-xl bg-primary/10 px-4 py-3 text-sm">
            Seu plano vence em {formatDate(plan.current_period_end)} e não renova sozinho (Pix ou cartão à vista). Renove abaixo
            {plan.renova_como === "escudeiro_anual" && plan.plan_id === "ancestral" ? " como Escudeiro anual; seu selo de fundador continua." : "."}
          </p>
        )}
        {plan?.active && !plan.trial && !plan.cancela_no_fim && !plan.pagamento_unico && <CancelPlan plan={plan} onChanged={reload} />}
      </section>

      {plan && showPlans({ active: plan.active, trial: plan.trial ?? false, cancela_no_fim: plan.cancela_no_fim ?? false, current_period_end: plan.current_period_end ?? null }) && (
        <PlanCards onChanged={reload} showTrial={plan.trial_disponivel} highlight={plan.renova_como && plan.pagamento_unico ? plan.renova_como : null} />
      )}

      {plan?.active && <CoinsCard coins={plan.saldo_moedas ?? 0} />}

      <CloudData active={!!plan?.active} checking={!plan && !planError} />

      <TwoFactorCard />
      <MyDataCard
        onDeleted={() => {
          accountChanged();
          load().catch(toastError);
        }}
      />

    </div>
  );
}

/** "Assinatura ativa até 12/12", "cancelada, vale até…", "Teste grátis até…". */
function planStatusText(plan: Plan): string {
  const until = plan.current_period_end ? formatDate(plan.current_period_end) : "";
  if (plan.trial) return `Teste grátis até ${until}.`;
  if (plan.cancela_no_fim) return `Assinatura cancelada: vale até ${until} e não cobra de novo.`;
  return `Assinatura ativa${until ? ` até ${until}` : ""}.`;
}

/** Nome de cada tarefa do servidor no histórico. */
const TASK_NAMES: Record<string, string> = {
  questoes: "Questões",
  explicar: "Explicar melhor",
  tira_duvidas: "Tira-dúvidas",
  sala_avaliador_aluno: "Sala de aula",
  resumo: "Resumo/material",
  flashcards: "Flashcards",
  materias_cargo: "Matérias do edital",
};

/** Moedas da IA na nuvem: saldo e os últimos usos (o servidor é a fonte; aqui só mostra). */
function CoinsCard({ coins }: { coins: number }) {
  const [history, setHistory] = useState<CoinUse[] | null>(null);
  const [live, setLive] = useState(coins);
  useAppEvent("coins", setLive);
  useEffect(() => {
    commands.coinHistory().then(setHistory, (e) => (setHistory([]), warn("histórico de moedas", e)));
  }, [live]);
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-soft">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Moedas da IA na nuvem</h2>
        <span className="tabular text-lg font-semibold">{formatCoins(live)}</span>
      </div>
      <p className="text-xs text-muted-foreground">
        Renovam todo mês com a assinatura (não acumulam). Pedido que falha não é cobrado. Preço de cada tarefa em Configurações → IA.
      </p>
      {history === null ? (
        <p className="text-sm text-muted-foreground">Carregando o histórico…</p>
      ) : history.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum uso ainda.</p>
      ) : (
        <ul className="divide-y divide-border/60 text-sm">
          {history.map((h) => (
            <li key={`${h.created_at}-${h.task}`} className="flex items-center justify-between gap-3 py-1.5">
              <span className="min-w-0 truncate">
                {TASK_NAMES[h.task] ?? h.task}
                <span className="text-muted-foreground"> · {ago(h.created_at)}</span>
              </span>
              <span className={cn("tabular shrink-0", !h.ok && "text-muted-foreground")}>{h.ok ? `−${h.moedas}` : "falhou, sem custo"}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}


/** Nuvem: backup automático diário, backup na hora e restaurar de outro PC. */
function CloudData({ active, checking }: { active: boolean; checking: boolean }) {
  const [auto, setAuto] = useState(true);
  const [list, setList] = useState<CloudBackup[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => void commands.cloudBackups().then(setList, (e) => (setList([]), warn("listar backups da nuvem", e)));
  useEffect(() => {
    void getFlag("cloud_backup", true).then(setAuto);
  }, []);
  // sem plano também: os backups ficam 30 dias depois do fim da assinatura e o dono ainda restaura
  useEffect(() => {
    if (!checking) load();
  }, [checking]);

  async function backupNow() {
    setBusy(true);
    try {
      const b = await commands.cloudBackupNow();
      toast(`Backup enviado (${b.kb.toLocaleString("pt-BR")} KB)`, "success");
      load();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  const last = list?.[0];
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
      <div className="flex flex-wrap items-start gap-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
          <CloudUpload className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Seus estudos na nuvem</h2>
          <p className="text-sm text-muted-foreground">
            {checking
              ? "Conferindo o seu plano…"
              : !active
                ? list && list.length > 0
                  ? "Sua assinatura terminou: os backups ficam aqui por 30 dias depois do fim e dá para restaurar. Depois são apagados."
                  : "O backup na nuvem vem com qualquer plano. Sem plano, use o backup no PC (Configurações → Sistema)."
                : last
                  ? `Último backup ${ago(backupDate(last))}. A nuvem guarda os 5 mais recentes (até 50 MB cada; 1 automático e 3 manuais por dia).`
                  : list
                    ? "Nenhum backup ainda. Faça o primeiro agora."
                    : "Lendo os backups…"}
          </p>
        </div>
        <Button variant="secondary" disabled={!active || !!busy} onClick={() => void backupNow()}>
          {busy ? <Loader2 className="animate-spin" /> : <CloudUpload />} Fazer backup agora
        </Button>
      </div>

      <label className={cn("flex items-center gap-3 rounded-xl bg-secondary/50 px-4 py-3", !active && "opacity-60")}>
        <ShieldCheck className="size-4 shrink-0 text-primary" />
        <span className="flex-1">
          <span className="block text-sm font-medium">Backup automático diário</span>
          <span className="block text-xs text-muted-foreground">Uma cópia por dia, em segundo plano, enquanto o app estiver aberto. Só você acessa.</span>
        </span>
        <Switch
          checked={auto}
          disabled={!active}
          onCheckedChange={(on) => {
            setAuto(on);
            saveFlag("cloud_backup", on);
          }}
        />
      </label>

      {list && list.length > 0 && (
        <details className="text-sm" open={!active}>
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Restaurar da nuvem (novo PC ou depois de formatar)</summary>
          <p className="mt-2 text-xs text-muted-foreground">O estado atual fica guardado como “antes-de-restaurar” em Documentos › Grifo Quest › backups. Depois o app reinicia.</p>
          <div className="mt-2">
            <CloudRestoreList list={list} />
          </div>
        </details>
      )}
    </section>
  );
}

function Perks() {
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <Perk icon={<Users className="size-4" />} title="Comunidade" text="Fórum por concurso, amigos e mensagens." />
      <Perk icon={<Sparkles className="size-4" />} title="IA na nuvem" text="Sem precisar de placa de vídeo." />
      <Perk icon={<CloudUpload className="size-4" />} title="Backup" text="Seus estudos salvos na nuvem." />
      <Perk icon={<Palette className="size-4" />} title="Skins" text="Visuais novos para o Grifinho." soon />
    </ul>
  );
}

function Perk({ icon, title, text, soon }: { icon: ReactNode; title: string; text: string; soon?: boolean }) {
  return (
    <li className="space-y-1 rounded-xl bg-secondary/50 p-3">
      <span className={cn("flex items-center gap-1.5 text-sm font-medium", soon ? "text-muted-foreground" : "text-primary")}>
        {icon} {title}
        {soon && <span className="ml-auto rounded-full bg-card px-2 py-0.5 text-[10px] font-normal text-muted-foreground">em breve</span>}
      </span>
      <span className="block text-xs text-muted-foreground">{text}</span>
    </li>
  );
}

/** "G" do Google em cores (sem depender de imagem de fora). */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-4" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/**
 * Login e cadastro do Grifo Quest Cloud. `bare`: sem moldura nem mascote (popup e assistente).
 * Regras: "Entrar" (senha ou Google) não pede nada além da conta; quem tem termos antigos vê a faixa
 * dos termos. "Criar conta" pede os dados, a idade e o aceite antes de criar. Conta nova pelo Google
 * completa o cadastro (dados, idade e aceite) na tela "Complete seu cadastro", logo depois.
 */
export function SignIn({ onDone, bare }: { onDone: (s: AccountStatus) => void; bare?: boolean }) {
  const [mode, setMode] = useState<"entrar" | "criar">("entrar");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [details, setDetails] = useState<DetailsDraft>(EMPTY_DETAILS);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [waitingGoogle, setWaitingGoogle] = useState(false);
  /** Conta criada, esperando o código que chegou no e-mail. */
  const [pendingCode, setPendingCode] = useState<{ email: string; birth: string | null } | null>(null);
  const [code, setCode] = useState("");
  const creating = mode === "criar";
  const handleState = useHandleCheck(creating ? details.handle : "");
  const problems = creating ? detailsProblems(details) : [];
  const mismatch = creating && confirm.length > 0 && confirm !== password;
  const ready =
    !!email.trim() &&
    (creating ? agreed && passwordOk(password) && confirm === password && problems.length === 0 && handleState !== "taken" : password.length >= 1);

  /** Depois de entrar. Conta criada aqui: grava o aceite dos termos (se falhar, a faixa pede de novo). */
  async function finish(s: AccountStatus, accept: boolean) {
    forgetCloudAccess();
    if (accept) {
      await acceptCurrentTerms().catch((e) => warn("aceitar os termos", e));
    }
    emit("terms");
    onDone(s);
  }

  /** Google: abre o navegador e espera a volta (até 3 min). */
  const google = async () => {
    setBusy(true);
    setWaitingGoogle(true);
    try {
      await finish(await commands.accountSignInGoogle(), false);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
      setWaitingGoogle(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    try {
      if (!creating) {
        const s = await commands.accountSignInPassword(email, password);
        setPassword("");
        await finish(s, false);
        return;
      }
      // confere o @ antes de criar a conta (senão a conta nasce e o @ falha depois)
      if (!(await commands.handleAvailable(details.handle))) {
        toast("Esse @ já é de alguém. Tente outro.", "error");
        return;
      }
      const birth = parseBirth(details.birthText);
      const s = await commands.accountSignUpPassword(email, password);
      setPassword("");
      setConfirm("");
      if (s.needs_code) {
        setPendingCode({ email: s.email ?? email, birth });
        setCode("");
        return;
      }
      await afterSignup(s, birth);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  /** Conta nova logada: grava os dados do cadastro e o aceite dos termos. */
  async function afterSignup(s: AccountStatus, birth: string | null) {
    forgetCloudAccess();
    if (s.signed_in && birth) {
        // se falhar aqui, a tela "Complete seu cadastro" pede de novo
      await completeSignup({ handle: details.handle, phone: details.phone, birth, name: details.name }).catch((e) => warn("completar o cadastro", e));
    }
    await finish(s, true);
  }

  const confirmCode = async () => {
    if (!pendingCode) return;
    setBusy(true);
    try {
      const s = await commands.accountVerifyCode(pendingCode.email, code);
      const birth = pendingCode.birth;
      setPendingCode(null);
      await afterSignup(s, birth);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!pendingCode) return;
    try {
      await commands.accountResendSignup(pendingCode.email);
      toast("Mandamos um código novo. Confira também o spam.", "success");
    } catch (e) {
      toastError(e);
    }
  };

  if (pendingCode) {
    return (
      <section className={cn("mx-auto max-w-md space-y-4", !bare && "rounded-2xl border border-border bg-card p-7 shadow-soft")}>
        <h3 className="font-semibold">Confirme seu e-mail</h3>
        <p className="text-sm text-muted-foreground">
          Mandamos um código de 6 dígitos para <strong className="text-foreground">{pendingCode.email}</strong>. Digite aqui para terminar de criar a conta.
        </p>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length === 6 && !busy) void confirmCode();
          }}
        >
          <CodeInput value={code} onChange={setCode} disabled={busy} />
          <Button type="submit" size="lg" className="h-10 w-full" disabled={busy || code.length !== 6}>
            {busy ? <Loader2 className="animate-spin" /> : <UserPlus />} Confirmar e entrar
          </Button>
        </form>
        <div className="flex justify-between text-xs text-muted-foreground">
          <button type="button" className="hover:underline" disabled={busy} onClick={() => void resend()}>
            Não chegou? Mandar de novo
          </button>
          <button type="button" className="hover:underline" disabled={busy} onClick={() => setPendingCode(null)}>
            Voltar
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className={cn("space-y-6", !bare && "rounded-2xl border border-border bg-card p-7 shadow-soft")}>
      {!bare && (
        <div className="flex flex-col items-center gap-3 text-center">
          <motion.div {...breathe}>
            <Mascot look="crown" scale={5} />
          </motion.div>
          <div className="max-w-md space-y-1">
            <h2 className="retro text-xs text-primary">Grifo Quest Cloud</h2>
            <p className="text-sm text-muted-foreground">
              Entre ou crie sua conta: a comunidade é grátis, e a IA na nuvem e o backup vêm com o teste grátis. Sem conta, o app funciona igual no seu PC.
            </p>
          </div>
        </div>
      )}

      <form
        className="mx-auto max-w-md space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy) void submit();
        }}
      >
        <Button type="button" variant="secondary" size="lg" className="h-10 w-full" disabled={busy} onClick={() => void google()}>
          {waitingGoogle ? <Loader2 className="animate-spin" /> : <GoogleMark />}
          {waitingGoogle ? "Termine no navegador…" : "Continuar com Google"}
        </Button>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" /> ou com e-mail e senha <span className="h-px flex-1 bg-border" />
        </div>

        <Segmented
          label="Entrar ou criar conta"
          value={mode}
          onChange={setMode}
          options={[
            ["entrar", "Entrar"],
            ["criar", "Criar conta"],
          ]}
        />
        {creating && <BetaNotice />}
        {creating && <DetailsFields value={details} onChange={setDetails} disabled={busy} handleState={handleState} />}
        <div className="space-y-1.5">
          <Label htmlFor="account-email">E-mail</Label>
          <Input id="account-email" type="email" autoComplete="email" value={email} disabled={busy} onChange={(e) => setEmail(e.target.value)} className="h-10" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="account-password">Senha</Label>
          <PasswordInput id="account-password" value={password} onChange={setPassword} disabled={busy} autoComplete={creating ? "new-password" : "current-password"} />
        </div>
        {creating && (
          <>
            <PasswordMeter password={password} />
            <div className="space-y-1.5">
              <Label htmlFor="account-confirm">Confirme a senha</Label>
              <PasswordInput id="account-confirm" value={confirm} onChange={setConfirm} disabled={busy} autoComplete="new-password" invalid={mismatch} />
              {mismatch && <p className="text-xs text-destructive">As senhas não são iguais.</p>}
            </div>
            <TermsCheckbox checked={agreed} onChange={setAgreed} disabled={busy} />
          </>
        )}
        <Button type="submit" size="lg" className="h-10 w-full" disabled={busy || !ready}>
          {busy && !waitingGoogle ? <Loader2 className="animate-spin" /> : creating ? <UserPlus /> : <LogIn />}
          {creating ? "Criar conta" : "Entrar"}
        </Button>
        {creating && (problems.length > 0 || !agreed) && (
          <p className="text-center text-xs text-muted-foreground">{problems[0] ?? "Marque a idade e o aceite dos termos para criar a conta."}</p>
        )}
        <p className="text-center text-xs text-muted-foreground">Com o Google, conta nova completa o cadastro logo depois de entrar.</p>
      </form>
      {!bare && <Perks />}
    </section>
  );
}
