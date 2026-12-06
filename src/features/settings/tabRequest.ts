import { emit } from "@/lib/bus";

/** Abas da Config. */
export type SettingsTab = "conta" | "aparencia" | "pomodoro" | "ia" | "sistema";

// Fora do componente: o menu pede uma aba antes de a tela da Config (lazy) montar.
let lastTab: SettingsTab = "ia";

export const getSettingsTab = (): SettingsTab => lastTab;

export function setSettingsTab(t: SettingsTab) {
  lastTab = t;
}

/** Abre a Config já numa aba (o menu leva à Conta). */
export function requestSettingsTab(t: SettingsTab) {
  lastTab = t;
  emit("settingsTab", t);
}
