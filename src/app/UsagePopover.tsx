// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState, type ReactNode } from "react";
import { Popover } from "radix-ui";
import { Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrialOffer } from "@/features/settings/TrialOffer";
import type { Account } from "@/lib/access";
import { commands, type CoinUse } from "@/lib/bindings";
import { formatCoins } from "@/lib/cloudAi";
import { entryPlanLabel, useOffer } from "@/lib/plans";
import { byTask, usageOf, type Usage } from "@/lib/usage";
import { cn, warn } from "@/lib/utils";

const BAR: Record<Usage["level"], string> = { ok: "bg-primary", warn: "bg-[oklch(0.75_0.15_75)]", danger: "bg-destructive" };

/** Barra fininha de uso (menu e popup). */
export function UsageBar({ usage, big }: { usage: Usage; big?: boolean }) {
  return (
    <span
      role="progressbar"
      aria-valuenow={usage.pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Moedas usadas no período"
      className={cn("block w-full overflow-hidden rounded-full bg-muted", big ? "h-2.5" : "h-1.5")}
    >
      <span className={cn("block h-full rounded-full transition-[width] duration-500", BAR[usage.level])} style={{ width: `${Math.max(usage.pct, usage.used > 0 ? 3 : 0)}%` }} />
    </span>
  );
}

/**
 * Popup de uso das moedas (clicar no chip da conta). Barra grande, quando renova, gasto por tarefa
 * no período e os atalhos. Sem teste nem plano: a oferta do teste grátis.
 */
export function UsagePopover({ account, children, openAccount }: { account: Account; children: ReactNode; openAccount: () => void }) {
  const [open, setOpen] = useState(false);
  const offer = useOffer();
  const [history, setHistory] = useState<CoinUse[] | null>(null);
  const usage = usageOf(account);
  useEffect(() => {
    if (!open || !account.cloud) return;
    commands.coinHistory().then(setHistory, (e) => (setHistory([]), warn("histórico de moedas", e)));
  }, [open, account.cloud, account.coins]);
  const tasks = history ? byTask(history, account.periodStart) : [];

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="right"
          align="start"
          sideOffset={10}
          className="@container z-50 w-80 space-y-4 rounded-2xl border border-border bg-popover p-5 text-sm shadow-lift data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <div>
            <p className="font-semibold">{account.name}</p>
            <p className="truncate text-xs text-muted-foreground">{account.email}</p>
          </div>

          {usage ? (
            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">Moedas da IA na nuvem</span>
                <span className="tabular text-xs text-muted-foreground">{usage.pct}% usado</span>
              </div>
              <UsageBar usage={usage} big />
              <div className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span className="tabular">
                  {formatCoins(usage.left)} de {usage.total.toLocaleString("pt-BR")}
                </span>
                <span>{usage.resetLabel}</span>
              </div>
              {history && tasks.length > 0 && (
                <ul className="space-y-1 border-t border-border pt-3">
                  {tasks.map((t) => (
                    <li key={t.task} className="flex justify-between gap-2 text-xs">
                      <span>
                        {t.label} <span className="text-muted-foreground">· {t.uses}×</span>
                      </span>
                      <span className="tabular">{t.coins.toLocaleString("pt-BR")}</span>
                    </li>
                  ))}
                </ul>
              )}
              {history && tasks.length === 0 && <p className="text-xs text-muted-foreground">Nada gasto neste período ainda.</p>}
            </div>
          ) : account.trialAvailable ? (
            <div className="space-y-2">
              <p className="text-muted-foreground">A comunidade é livre. A IA na nuvem e o backup vêm com o teste grátis:</p>
              <TrialOffer compact onDone={() => setOpen(false)} />
            </div>
          ) : (
            <p className="text-muted-foreground">Conta grátis: a comunidade é livre. A IA na nuvem e o backup vêm com {offer ? entryPlanLabel(offer) || "um plano" : "um plano"}.</p>
          )}

          <Button
            variant="secondary"
            size="sm"
            className="w-full"
            onClick={() => {
              setOpen(false);
              openAccount();
            }}
          >
            <Settings /> Conta e plano
          </Button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
