// SPDX-License-Identifier: AGPL-3.0-only
// Campos do cadastro: senha com medidor de força, confirmação, e os dados da conta (nome, @ da
// comunidade, celular, nascimento). Usados no "Criar conta" e no "Complete seu cadastro" (Google).

import { useEffect, useState } from "react";
import { AtSign, Check, Circle, Eye, EyeOff, Loader2, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { commands } from "@/lib/bindings";
import { openLegal } from "@/lib/legal";
import { formatBirth, formatPhone, handleOk, MIN_AGE, normalizeHandle, passwordRules, passwordStrength, STRENGTH_LABEL } from "@/lib/signup";
import { cn, warn } from "@/lib/utils";

export function PasswordInput({
  id,
  value,
  onChange,
  disabled,
  autoComplete,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  autoComplete: string;
  invalid?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 pr-10"
      />
      <button
        type="button"
        aria-label={show ? "Esconder a senha" : "Mostrar a senha"}
        className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:text-foreground"
        onClick={() => setShow((v) => !v)}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

const STRENGTH_TONE = ["bg-border", "bg-destructive", "bg-amber-500", "bg-lime-500", "bg-success"] as const;
const STRENGTH_TEXT = ["", "text-destructive", "text-amber-500", "text-lime-500", "text-success"] as const;

/** Barrinha de força (4 segmentos) + lista do que falta. */
export function PasswordMeter({ password }: { password: string }) {
  const level = passwordStrength(password);
  const rules = passwordRules(password);
  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-1" role="meter" aria-label="Força da senha" aria-valuemin={0} aria-valuemax={4} aria-valuenow={level}>
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors", i <= level ? STRENGTH_TONE[level] : "bg-border")} />
          ))}
        </div>
        <span className={cn("w-16 text-right text-xs font-medium", STRENGTH_TEXT[level])}>{STRENGTH_LABEL[level]}</span>
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        {rules.map((r) => (
          <li key={r.id} className={cn("flex items-center gap-1.5", r.ok ? "text-success" : "text-muted-foreground", r.id === "symbol" && "col-span-2")}>
            {r.ok ? <Check className="size-3.5 shrink-0" /> : <Circle className="size-3 shrink-0" />}
            {r.label}
            {!r.required && !r.ok && <span className="opacity-70">(opcional)</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Tenho 18 anos ou mais, li e aceito os termos e a privacidade" (cadastro e "Complete seu cadastro"). */
export function TermsCheckbox({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-secondary/50 px-3 py-2.5 text-sm text-muted-foreground">
      <input type="checkbox" className="mt-1 size-4 accent-[var(--primary)]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        Tenho 18 anos ou mais, li e aceito os{" "}
        <button type="button" className="text-primary hover:underline" onClick={() => openLegal("termos")}>
          termos de uso
        </button>{" "}
        e a{" "}
        <button type="button" className="text-primary hover:underline" onClick={() => openLegal("privacidade")}>
          política de privacidade
        </button>
        .
      </span>
    </label>
  );
}

export type DetailsDraft = { name: string; handle: string; phone: string; birthText: string };

export const EMPTY_DETAILS: DetailsDraft = { name: "", handle: "", phone: "", birthText: "" };

type HandleState = "idle" | "checking" | "free" | "taken" | "invalid";

/** Confere o @ no servidor enquanto a pessoa digita (espera 400 ms parada). */
export function useHandleCheck(handle: string): HandleState {
  const [state, setState] = useState<HandleState>("idle");
  useEffect(() => {
    if (!handle) {
      setState("idle");
      return;
    }
    if (!handleOk(handle)) {
      setState("invalid");
      return;
    }
    setState("checking");
    let live = true;
    const t = setTimeout(() => {
      commands.handleAvailable(handle).then(
        (ok) => {
          if (live) setState(ok ? "free" : "taken");
        },
        (e) => {
          warn("conferir o @", e);
          if (live) setState("idle");
        },
      );
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [handle]);
  return state;
}

/** Nome, @, celular e nascimento. */
export function DetailsFields({ value, onChange, disabled, handleState }: { value: DetailsDraft; onChange: (v: DetailsDraft) => void; disabled?: boolean; handleState: HandleState }) {
  const set = (patch: Partial<DetailsDraft>) => onChange({ ...value, ...patch });
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="signup-name">Como quer ser chamado</Label>
          <Input
            id="signup-name"
            autoComplete="given-name"
            maxLength={40}
            value={value.name}
            disabled={disabled}
            onChange={(e) => set({ name: e.target.value })}
            className="h-10"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="signup-handle">Seu @ na comunidade</Label>
          <div className="relative">
            <AtSign className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="signup-handle"
              autoComplete="username"
              value={value.handle}
              disabled={disabled}
              aria-invalid={handleState === "taken" || handleState === "invalid" || undefined}
              onChange={(e) => set({ handle: normalizeHandle(e.target.value) })}
              className="h-10 pr-9 pl-9"
            />
            <span className="absolute top-1/2 right-3 -translate-y-1/2">
              {handleState === "checking" && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
              {handleState === "free" && <Check className="size-4 text-success" />}
              {(handleState === "taken" || handleState === "invalid") && <X className="size-4 text-destructive" />}
            </span>
          </div>
        </div>
      </div>
      <p className={cn("-mt-2 text-xs", handleState === "taken" || handleState === "invalid" ? "text-destructive" : "text-muted-foreground")}>
        {handleState === "taken"
          ? "Esse @ já é de alguém. Tente outro."
          : handleState === "invalid"
            ? "De 3 a 20 letras, números ou _ (sem acento)."
            : "É como te acham na comunidade. Dá para trocar depois no perfil."}
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="signup-phone">Celular</Label>
          <Input
            id="signup-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="(11) 98765-4321"
            value={value.phone}
            disabled={disabled}
            onChange={(e) => set({ phone: formatPhone(e.target.value) })}
            className="h-10"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="signup-birth">Data de nascimento</Label>
          <Input
            id="signup-birth"
            inputMode="numeric"
            autoComplete="bday"
            placeholder="dd/mm/aaaa"
            value={value.birthText}
            disabled={disabled}
            onChange={(e) => set({ birthText: formatBirth(e.target.value) })}
            className="h-10"
          />
        </div>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">Só para maiores de {MIN_AGE} anos. Celular e nascimento não aparecem para ninguém.</p>
    </div>
  );
}
