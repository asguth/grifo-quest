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
        // o Sheet não rola sozinho: cada conteúdo cuida da própria rolagem
        <div className="h-full overflow-y-auto px-8 py-8 @container">
        <article
          className="legal-doc mx-auto max-w-3xl space-y-4 pb-16 text-[15px] leading-7 text-foreground/90 [&_a]:text-primary [&_a]:underline-offset-2 hover:[&_a]:underline [&_blockquote]:my-6 [&_blockquote]:rounded-xl [&_blockquote]:border [&_blockquote]:border-border [&_blockquote]:bg-secondary/50 [&_blockquote]:px-5 [&_blockquote]:py-4 [&_h1]:mb-2 [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:leading-tight [&_h1]:text-foreground [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground [&_li]:my-1.5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-6 [&_strong]:text-foreground [&_table]:my-6 [&_table]:w-full [&_table]:border-collapse [&_table]:text-sm [&_td]:border-t [&_td]:border-border [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top [&_th]:border-b-2 [&_th]:border-border [&_th]:px-3 [&_th]:py-2.5 [&_th]:text-left [&_th]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6"
          // texto do próprio repositório (docs/legal), não de terceiros
          dangerouslySetInnerHTML={{ __html: legalHtml(doc) }}
        />
        </div>
      )}
    </Sheet>
  );
}
