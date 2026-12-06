// SPDX-License-Identifier: AGPL-3.0-only
// Assinatura mensal com cartão num popup do app, sem conta no Mercado Pago. O formulário é o Card Payment
// Brick oficial (SDK do Mercado Pago): número, validade e código ficam em campos seguros do próprio
// Mercado Pago e viram um token de uso único. O app e o servidor só veem o token
// (`checkout` cria a assinatura "autorizada"; o MP cobra todo mês e o webhook ativa o plano).

import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { CreditCard, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { price, subscribeWithCard, type CardCheckout as Offer } from "@/lib/plans";

type BrickController = { unmount(): void };
type CardFormData = { token: string };
type BrickSettings = {
  initialization: { amount: number; payer: { email: string } };
  customization: {
    paymentMethods: { maxInstallments: number; types: { excluded: string[] } };
    visual: { style: { theme: "default" | "dark" }; texts: { formSubmit: string } };
  };
  callbacks: {
    onReady: () => void;
    onSubmit: (data: CardFormData) => Promise<void>;
    onError: (e: { message?: string }) => void;
  };
};
type MercadoPagoSdk = { bricks(): { create(kind: "cardPayment", container: string, settings: BrickSettings): Promise<BrickController> } };
type MercadoPagoCtor = new (publicKey: string, opts: { locale: string }) => MercadoPagoSdk;

declare global {
  interface Window {
    MercadoPago?: MercadoPagoCtor;
  }
}

const SDK_URL = "https://sdk.mercadopago.com/js/v2";
const CONTAINER = "grifo-card-brick";
let sdk: Promise<MercadoPagoCtor> | null = null;

/** Carrega o SDK do Mercado Pago uma vez (só quando alguém vai assinar). */
function loadSdk(): Promise<MercadoPagoCtor> {
  if (window.MercadoPago) return Promise.resolve(window.MercadoPago);
  if (sdk) return sdk;
  sdk = new Promise<MercadoPagoCtor>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SDK_URL;
    s.async = true;
    s.onload = () => {
      if (window.MercadoPago) resolve(window.MercadoPago);
      else reject(new Error("O formulário do Mercado Pago não carregou."));
    };
    s.onerror = () => reject(new Error("Sem conexão com o Mercado Pago. Confira a internet e tente de novo."));
    document.head.appendChild(s);
  });
  sdk.catch(() => {
    sdk = null;
  });
  return sdk;
}

/** Tema do formulário pelo fundo do app (temas claros e escuros). */
function brickTheme(): "default" | "dark" {
  const m = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g);
  if (!m || m.length < 3) return "dark";
  const [r, g, b] = m.map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b < 128 ? "dark" : "default";
}

export function CardCheckout({ planId, planName, offer, onDone, onClose }: { planId: string; planName: string; offer: Offer; onDone: () => void; onClose: () => void }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // o Brick só é criado quando a caixa do popup já está na tela (o Portal monta depois)
  const [host, setHost] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!host) return;
    let brick: BrickController | null = null;
    let live = true;
    loadSdk()
      .then((Ctor) => {
        if (!live) return;
        const mp = new Ctor(offer.public_key, { locale: "pt-BR" });
        return mp.bricks().create("cardPayment", CONTAINER, {
          initialization: { amount: offer.valor_centavos / 100, payer: { email: offer.email } },
          customization: {
            // assinatura só no crédito, sem parcelar
            paymentMethods: { maxInstallments: 1, types: { excluded: ["debit_card", "prepaid_card"] } },
            visual: { style: { theme: brickTheme() }, texts: { formSubmit: "Assinar" } },
          },
          callbacks: {
            onReady: () => {
              if (live) setReady(true);
            },
            onSubmit: async ({ token }) => {
              setError(null);
              try {
                await subscribeWithCard(planId, token);
                if (live) setDone(true);
                onDone();
              } catch (e) {
                if (live) setError(e instanceof Error ? e.message : String(e));
                // o Brick mostra o botão de novo quando a promessa falha
                throw e;
              }
            },
            onError: (e) => {
              if (live) setError(e.message ? `Mercado Pago: ${e.message}` : "O formulário do Mercado Pago deu erro. Tente de novo.");
            },
          },
        });
      })
      .then((b) => {
        if (b && !live) b.unmount();
        else if (b) brick = b;
      })
      .catch((e: unknown) => {
        if (live) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      live = false;
      brick?.unmount();
    };
  }, [host, planId, offer, onDone]);

  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed top-1/2 left-1/2 z-50 max-h-[92vh] w-[min(520px,94vw)] -translate-x-1/2 -translate-y-1/2 space-y-3 overflow-y-auto rounded-2xl border border-border bg-background p-6 shadow-lift data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <Dialog.Title className="flex items-center gap-2 pr-8 font-semibold">
            <CreditCard className="size-4 text-primary" /> {planName}: {price(offer.valor_centavos)}/mês
          </Dialog.Title>
          <Dialog.Description className="text-xs text-muted-foreground">Cartão de crédito, renova todo mês. Cancele quando quiser, aqui mesmo no app.</Dialog.Description>
          {done ? (
            <>
              <p className="rounded-xl bg-primary/10 px-3 py-2.5 text-sm">
                Assinatura feita! O Mercado Pago cobra a primeira mensalidade em instantes e o seu plano ativa sozinho (pode levar alguns minutos).
              </p>
              <Button className="w-full" onClick={onClose}>
                Fechar
              </Button>
            </>
          ) : (
            <>
              {!ready && !error && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Abrindo o formulário seguro do Mercado Pago…
                </p>
              )}
              <div id={CONTAINER} ref={setHost} />
              {error && <p className="text-sm text-destructive">{error}</p>}
              <p className="text-xs text-muted-foreground">Os dados do cartão vão direto para o Mercado Pago; o Grifo Quest não vê nem guarda o número.</p>
            </>
          )}
          <Dialog.Close
            aria-label="Fechar"
            className="absolute top-4 right-4 grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="size-4" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
