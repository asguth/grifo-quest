// SPDX-License-Identifier: AGPL-3.0-only
import { emit } from "@/lib/bus";

/** Abas de Matérias. */
export type SubjectsTab = "edital" | "provas";

// Fora do componente: o Início pede uma aba antes de a tela (lazy) montar.
let lastTab: SubjectsTab = "edital";

export const getSubjectsTab = (): SubjectsTab => lastTab;

export function setSubjectsTab(t: SubjectsTab) {
  lastTab = t;
}

/** Abre Matérias já numa aba ("gerenciar" do widget da prova vai direto para Provas). */
export function requestSubjectsTab(t: SubjectsTab) {
  lastTab = t;
  emit("subjectsTab", t);
}
