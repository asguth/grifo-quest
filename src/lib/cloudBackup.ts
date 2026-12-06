// SPDX-License-Identifier: AGPL-3.0-only
import type { RestoreCheck } from "@/lib/bindings";

/** O que avisar antes de restaurar um backup da nuvem (vazio = pode seguir sem susto). */
export function restoreWarnings(c: Pick<RestoreCheck, "device" | "other_device" | "older_than_local" | "newer_schema">): string[] {
  const out: string[] = [];
  if (c.newer_schema) out.push("Esse backup é de uma versão mais nova do Grifo Quest. Atualize o app antes de restaurar.");
  if (c.other_device) out.push(`Esse backup veio de outro PC (${c.device}). O banco deste PC será substituído pelo daquele.`);
  if (c.older_than_local) out.push("Este PC tem estudos mais novos que esse backup. O que foi feito depois dele se perde (fica uma cópia em Documentos › Grifo Quest › backups).");
  return out;
}
