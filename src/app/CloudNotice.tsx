// SPDX-License-Identifier: AGPL-3.0-only
import { toast } from "@/components/toast";
import { events } from "@/lib/bindings";
import { emit } from "@/lib/bus";
import { cloudNotice } from "@/lib/cloudAi";
import { useTauriEvent } from "@/lib/hooks";
import { setPref } from "@/lib/prefs";
import { warn } from "@/lib/utils";
import { requestSettingsTab } from "@/features/settings/tabRequest";
import { requireSignIn } from "@/lib/signin";
import { startTrial } from "@/features/settings/TrialOffer";

/**
 * Quando a nuvem do Grifo recusa um pedido (moedas, plano, login, limite), o Grifinho avisa com um
 * botão que resolve: Assinar/Ver planos/Entrar levam à Conta; "Usar o Econômico" troca o nível.
 * Montado uma vez no App; o erro da própria tela tem o mesmo texto e não aparece em dobro.
 */
export function CloudNoticeHost() {
  useTauriEvent(events.cloudAiNotice, (n) => {
    const notice = cloudNotice(n.code, n.level, n.message);
    const action = notice.action;
    if (!action) {
      toast(notice.text, "error");
      return;
    }
    toast(notice.text, "error", {
      label: action.label,
      onClick: () => {
        if (action.kind === "teste") {
          startTrial().catch((e) => warn("ativar o teste grátis", e));
          return;
        }
        if (action.kind === "entrar") {
          void requireSignIn("Entre na sua conta para usar a IA na nuvem do Grifo.");
          return;
        }
        if (action.kind === "termos") {
          emit("terms");
          return;
        }
        if (action.kind === "consentimento") {
          emit("ai_consent");
          return;
        }
        if (action.kind === "economico") {
          setPref("cloud_model", "economico").then(
            () => toast("Pronto: a nuvem do Grifo agora usa o Econômico.", "success"),
            (e) => warn("trocar o nível da nuvem", e),
          );
          return;
        }
        requestSettingsTab("conta");
        emit("navigate", "config");
      },
    });
  });
  // saldo novo depois de cada resposta: o menu atualiza sem perguntar ao servidor
  useTauriEvent(events.cloudCoins, (c) => emit("coins", c.available));
  return null;
}
