// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { useAppEvent } from "@/lib/bus";
import { LEGAL_TITLE, legalHtml, type LegalDoc } from "@/lib/legal";

/** Painel com os termos ou a privacidade (embutidos no app). Abre por `openLegal(doc)`. */
export function LegalHost() {
  const [doc, setDoc] = useState<LegalDoc | null>(null);
  useAppEvent("legal", setDoc);
  return (
    <Sheet open={doc !== null} onOpenChange={(o) => !o && setDoc(null)} title={doc ? LEGAL_TITLE[doc] : ""}>
      {doc && (
        <article
          className="legal-doc max-w-none space-y-3 text-sm leading-relaxed [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mt-5 [&_h2]:font-semibold [&_table]:w-full [&_table]:text-xs [&_td]:border-t [&_td]:border-border [&_td]:p-1.5 [&_th]:p-1.5 [&_th]:text-left [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:rounded-lg [&_blockquote]:bg-secondary/60 [&_blockquote]:p-3 [&_a]:text-primary"
          // texto do próprio repositório (docs/legal), não de terceiros
          dangerouslySetInnerHTML={{ __html: legalHtml(doc) }}
        />
      )}
    </Sheet>
  );
}
