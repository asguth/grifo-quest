// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from "react";
import { CloudDownload, Loader2, TriangleAlert } from "lucide-react";
import { toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { commands, type CloudBackup, type RestoreCheck } from "@/lib/bindings";
import { ago, formatDate } from "@/lib/format";
import { restoreWarnings } from "@/lib/cloudBackup";

/** `grifo-2026-11-25-120000(-auto).db.gz` → data ISO (UTC) quando o servidor não manda `created_at`. */
export function backupDate(b: Pick<CloudBackup, "name" | "created_at">): string | null {
  if (b.created_at) return b.created_at;
  const m = /^grifo-(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})(\d{2})/.exec(b.name);
  return m ? `${m[1]}T${m[2]}:${m[3]}:${m[4]}Z` : null;
}

/**
 * Lista de backups da nuvem com "Restaurar". Antes de trocar o banco, pergunta ao app o que avisar
 * (outro PC, mais antigo que o banco deste PC, versão mais nova do app) e só então confirma.
 */
export function CloudRestoreList({ list }: { list: CloudBackup[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [check, setCheck] = useState<RestoreCheck | null>(null);

  async function ask(name: string) {
    setBusy(name);
    try {
      setCheck(await commands.cloudRestoreCheck(name));
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  }

  async function restore(name: string) {
    setBusy(name);
    try {
      await commands.cloudRestore(name);
    } catch (e) {
      toastError(e);
      setBusy(null);
      setCheck(null);
    }
  }

  return (
    <ul className="space-y-1.5">
      {list.map((b) => {
        const open = check?.name === b.name;
        const warnings = open && check ? restoreWarnings(check) : [];
        const blocked = open && check?.newer_schema;
        return (
          <li key={b.name} className="space-y-2 rounded-lg border border-border px-3 py-2">
            <div className="flex items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block text-sm">{formatDate(backupDate(b))}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {ago(backupDate(b))} · {b.kb.toLocaleString("pt-BR")} KB · {b.kind === "auto" ? "automático" : "manual"}
                  {b.device ? ` · ${b.device}` : ""}
                </span>
              </span>
              {open ? (
                <>
                  <Button size="sm" variant="destructive" disabled={!!busy || !!blocked} onClick={() => void restore(b.name)}>
                    {busy === b.name && <Loader2 className="animate-spin" />} Confirmar (reinicia)
                  </Button>
                  <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => setCheck(null)}>
                    Cancelar
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => void ask(b.name)}>
                  {busy === b.name ? <Loader2 className="animate-spin" /> : <CloudDownload />} Restaurar
                </Button>
              )}
            </div>
            {warnings.length > 0 && (
              <ul className="space-y-1 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {warnings.map((w) => (
                  <li key={w} className="flex gap-2">
                    <TriangleAlert className="mt-0.5 size-3.5 shrink-0" /> {w}
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
