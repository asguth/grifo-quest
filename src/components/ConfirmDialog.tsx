// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { spring } from "@/lib/motion";

type Ask = { message: string; confirm: string; resolve: (ok: boolean) => void };
let ask: ((a: Ask) => void) | null = null;

/**
 * Pergunta antes de uma ação destrutiva (apagar). No lugar do `window.confirm`, que abre o diálogo do
 * WebView com outro visual e título técnico. Devolve true só se a pessoa confirmar.
 */
export async function confirmAction(message: string, confirm = "Apagar"): Promise<boolean> {
  // ponytail: sem o host montado (teste, janela sem App), cai no diálogo nativo
  if (!ask) return window.confirm(message);
  const open = ask;
  return new Promise<boolean>((resolve) => open({ message, confirm, resolve }));
}

export function ConfirmHost() {
  const [req, setReq] = useState<Ask | null>(null);
  useEffect(() => {
    ask = setReq;
    return () => {
      ask = null;
    };
  }, []);
  const answer = (ok: boolean) => {
    req?.resolve(ok);
    setReq(null);
  };

  return (
    <AnimatePresence>
      {req && (
        <motion.div
          className="fixed inset-0 z-[96] grid place-items-center bg-black/60 p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => answer(false)}
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-text"
            initial={{ y: 12, scale: 0.97 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 8, opacity: 0 }}
            transition={spring.snappy}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") answer(false);
            }}
            className="w-full max-w-sm space-y-5 rounded-2xl border border-border bg-card p-5 shadow-lift"
          >
            <p id="confirm-text" className="text-sm leading-relaxed">
              {req.message}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" autoFocus onClick={() => answer(false)}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={() => answer(true)}>
                <Trash2 /> {req.confirm}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
