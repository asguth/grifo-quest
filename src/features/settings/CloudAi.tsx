// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from "react";
import { Segmented } from "@/components/Segmented";
import { toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { commands, type CloudAiInfo_Serialize as CloudAiInfo, type CloudLevel } from "@/lib/bindings";
import { formatCoins, LEVELS, parseLevel } from "@/lib/cloudAi";
import type { Account } from "@/lib/access";
import { openLegal } from "@/lib/legal";
import { trialLabel, useOffer } from "@/lib/plans";
import { getPref, setPref } from "@/lib/prefs";
import { warn } from "@/lib/utils";
import { emit, useAppEvent } from "@/lib/bus";
import { aiConsent, consentState, setAiConsent, type AiConsent } from "@/lib/consent";
import { requestSettingsTab } from "./tabRequest";

/**
 * Configurações → IA: a IA na nuvem do Grifo (só no build com nuvem e com conta logada). Nível
 * Econômico/Caprichado e quanto cada tarefa custa em moedas, lido do servidor (o preço muda sem
 * versão nova do app).
 */
export function CloudAiCard({ account }: { account: Account }) {
  const [info, setInfo] = useState<CloudAiInfo | null>(null);
  const offer = useOffer();
  const [level, setLevel] = useState<CloudLevel>("economico");
  useEffect(() => {
    commands.cloudAiInfo().then(setInfo, (e) => warn("preços da nuvem", e));
    void getPref("cloud_model").then((v) => setLevel(parseLevel(v)));
  }, []);

  const [consent, setConsent] = useState<AiConsent | null>(null);
  const [consentTick, setConsentTick] = useState(0);
  useAppEvent("ai_consent_changed", () => setConsentTick((t) => t + 1));
  useEffect(() => {
    if (!account.signedIn) return;
    aiConsent().then(setConsent, (e) => warn("permissão da IA na nuvem", e));
  }, [account.signedIn, consentTick]);
  const consentNow = consentState(consent);
  const revoke = () => {
    setAiConsent(false).then(setConsent, toastError);
  };

  const choose = (l: CloudLevel) => {
    setLevel(l);
    setPref("cloud_model", l).catch(toastError);
  };
  const openAccount = () => requestSettingsTab("conta");

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">IA na nuvem do Grifo</h2>
        {account.coins !== null && <span className="tabular text-sm text-muted-foreground">{formatCoins(account.coins)} disponíveis</span>}
      </div>
      <p className="text-xs text-muted-foreground">
        Para quem não tem placa de vídeo nem outra IA: questões, explicações, tira-dúvidas e a Sala de aula rodam no servidor do Grifo e
        gastam moedas da sua assinatura (renovam todo mês). Tarefas de fundo nunca usam a nuvem. Escolha "Nuvem do Grifo" em "Quem faz
        cada tarefa", ou deixe no Automático: ela entra quando o resto não está disponível.
      </p>
      {info && !info.on && <p className="text-sm text-destructive">A IA na nuvem está desligada no momento. Tente mais tarde.</p>}
      <p className="rounded-md bg-secondary/60 p-3 text-xs text-muted-foreground">
        Beta: a nuvem usa o nível gratuito do Google Gemini, em que o Google pode usar o texto enviado para melhorar os produtos dele. Não escreva
        dados pessoais nas dúvidas nem na sala de aula.{" "}
        <button type="button" className="text-primary hover:underline" onClick={() => openLegal("privacidade")}>
          Política de privacidade
        </button>
      </p>
      {consentNow === "pendente" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/40 p-3 text-sm">
          <span>Sem a sua permissão, nada vai para a nuvem do Grifo.</span>
          <Button size="sm" onClick={() => emit("ai_consent")}>
            Ver e permitir
          </Button>
        </div>
      )}
      {consentNow === "ativo" && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Você permitiu o envio ao Google Gemini{consent?.em ? ` em ${new Date(consent.em).toLocaleDateString("pt-BR")}` : ""}.
          </span>
          <Button size="sm" variant="ghost" onClick={revoke}>
            Retirar a permissão
          </Button>
        </div>
      )}
      {!account.cloud && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-secondary/60 p-3 text-sm">
          <span>{offer ? `Toda conta pode ativar ${trialLabel(offer)}. Depois, é parte da assinatura.` : "Toda conta pode ativar um teste grátis. Depois, é parte da assinatura."}</span>
          <Button size="sm" onClick={openAccount}>
            Ver planos
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>Nível</span>
        <Segmented label="Nível da IA na nuvem" value={level} onChange={choose} options={LEVELS.map((l) => [l.id, l.label])} />
      </div>
      <p className="text-xs text-muted-foreground">{LEVELS.find((l) => l.id === level)?.hint}</p>
      {info && info.estimates.length > 0 && (
        <table className="w-full text-sm">
          <caption className="pb-1 text-left text-xs text-muted-foreground">Custo típico em moedas (o real depende do tamanho; arredonda para cima)</caption>
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="py-1 font-normal">Tarefa</th>
              <th className="py-1 text-right font-normal">Econômico</th>
              <th className="py-1 text-right font-normal">Caprichado</th>
            </tr>
          </thead>
          <tbody>
            {info.estimates.map((e) => (
              <tr key={e.task} className="border-t border-border/60">
                <td className="py-1">{e.label}</td>
                <td className={level === "economico" ? "tabular py-1 text-right font-medium" : "tabular py-1 text-right text-muted-foreground"}>{e.economico ?? "—"}</td>
                <td className={level === "caprichado" ? "tabular py-1 text-right font-medium" : "tabular py-1 text-right text-muted-foreground"}>{e.caprichado ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
