import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LevelUpOverlay } from "@/components/LevelUp";
import { AnnouncementPopup } from "./Announcement";
import { CloudNoticeHost } from "./CloudNotice";
import { AiConsentHost } from "./AiConsentHost";
import { TermsGate } from "./TermsGate";
import { LegalHost } from "./LegalHost";
import { SignInHost } from "./SignInHost";
import { BetaWelcome } from "./BetaWelcome";
import { SignupGate } from "./SignupGate";
import { MfaGate } from "./MfaGate";
import { requireSignIn } from "@/lib/signin";
import { CropHost } from "@/components/ImageCropper";
import { ExternalLinkHost } from "@/components/ExternalLink";
import Scenery from "@/components/Scenery";
import { Toaster } from "@/components/toast";
import { commands, events } from "@/lib/bindings";
import { useAppEvent } from "@/lib/bus";
import { getFlag, saveFlag } from "@/lib/prefs";
import { digitsClaimed, useKey, useTauriEvent } from "@/lib/hooks";
import { reportIssue } from "@/lib/report";
import { useTheme } from "@/lib/theme";
import { warn } from "@/lib/utils";
import { useAccount } from "@/lib/access";
import { toSlot, visibleSlots, type SlotId } from "./nav";
import { Sidebar } from "./Sidebar";
import { Tour } from "./Tour";
import { PageTransition, ScreenSkeleton } from "./transitions";
import { ConfirmHost } from "@/components/ConfirmDialog";

// Cada tela num chunk próprio: a janela abre rápido e só baixa o que for usado.
const DiaryScreen = lazy(() => import("@/features/diary/DiaryScreen"));
const StudyScreen = lazy(() => import("@/features/study/StudyScreen"));
const ClassroomScreen = lazy(() => import("@/features/classroom/ClassroomScreen"));
const SubjectsScreen = lazy(() => import("@/features/subjects/SubjectsScreen"));
const WorldScreen = lazy(() => import("@/features/world/WorldScreen"));
const SettingsScreen = lazy(() => import("@/features/settings/SettingsScreen"));
const CommunityScreen = lazy(() => import("@/features/community/CommunityScreen"));
const AdminScreen = lazy(() => import("@/features/admin/AdminScreen"));
const Onboarding = lazy(() => import("@/features/onboarding/Onboarding"));

/** Erro numa tela não derruba o app: mostra o aviso e deixa tentar de novo. */
class ScreenBoundary extends Component<{ where: string; children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto mt-16 max-w-md space-y-3 rounded-2xl border border-border bg-card p-6 text-center shadow-soft">
        <p className="font-semibold">Esta tela tropeçou.</p>
        <p className="text-sm text-muted-foreground">{this.state.error.message}</p>
        <div className="flex justify-center gap-4">
          <button className="text-sm text-primary underline-offset-4 hover:underline" onClick={() => this.setState({ error: null })}>
            Tentar de novo
          </button>
          <button
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            onClick={() => {
              const e = this.state.error;
              void reportIssue("bug", { title: `Erro na tela ${this.props.where}`, where: this.props.where, error: e ? `${e.message}

${e.stack ?? ""}` : undefined });
            }}
          >
            Reportar no GitHub
          </button>
        </div>
      </div>
    );
  }
}

export default function App() {
  const [slot, setSlotRaw] = useState<SlotId>("diario");
  // telas visitadas: Backspace e o botão "voltar" do mouse voltam para a anterior
  const trail = useRef<SlotId[]>([]);
  const setSlot = useCallback((next: SlotId) => {
    setSlotRaw((cur) => {
      if (cur !== next) trail.current = [...trail.current.slice(-29), cur];
      return next;
    });
  }, []);
  const back = useCallback(() => {
    const prev = trail.current.pop();
    if (prev) setSlotRaw(prev);
  }, []);
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || t.matches("input, textarea, select"));
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Backspace" || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || typing(e.target)) return;
      // com janela ou painel aberto o Backspace é dele, não da navegação
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      e.preventDefault();
      back();
    };
    // botão lateral do mouse (XButton1 = 3); o mousedown também é barrado para o WebView não navegar sozinho
    const stop = (e: MouseEvent) => {
      if (e.button === 3) e.preventDefault();
    };
    const onUp = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        back();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", stop);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", stop);
      window.removeEventListener("mouseup", onUp);
    };
  }, [back]);
  const { motion: motionOn } = useTheme();
  const [onboarding, setOnboarding] = useState<boolean | null>(null);
  const [tour, setTour] = useState(false);
  const account = useAccount();
  const community = account.community;

  useEffect(() => {
    commands.getProfile().then(
      (p) => {
        setOnboarding(!p.onboarded);
        // Quem já tinha configurado antes do tour existir também vê uma vez.
        if (p.onboarded) void getFlag("tour_done", false).then((done) => setTour(!done));
      },
      (e) => {
        warn("ler o perfil", e);
        setOnboarding(false);
      },
    );
  }, []);
  useAppEvent("onboarding", () => setOnboarding(true));
  useAppEvent("tour", () => setTour(true));
  useAppEvent("navigate", (s) => {
    const target = toSlot(s);
    if (target) setSlot(target);
  });
  // Boas-vindas do Windows pedem uma tela ("foco" = Estudo).
  useTauriEvent(events.navigateTo, (s) => {
    const target = toSlot(s);
    if (target) setSlot(target);
  });

  useKey((e) => {
    const target = visibleSlots(account.available, account.admin)[Number(e.key) - 1];
    if (target && !digitsClaimed()) setSlot(target.id);
  });

  if (onboarding === null) return null;
  if (onboarding) {
    return (
      <>
        <Suspense fallback={null}>
          <Onboarding
            onDone={() => {
              setOnboarding(false);
              setSlot("diario");
              // Primeira vez: o tour do menu logo depois do assistente.
              setTour(true);
            }}
          />
        </Suspense>
        <Toaster />
      </>
    );
  }

  const scenery = slot === "diario" && motionOn;
  return (
    <>
      <div className="flex h-screen overflow-hidden">
        <Sidebar slot={slot} go={setSlot} account={account} />

        <main className="relative flex-1 overflow-y-auto [scrollbar-gutter:stable]">
          <AnimatePresence>
            {scenery && (
              <motion.div
                key="scenery"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5 }}
                className="absolute inset-x-0 top-0 h-[300px]"
              >
                <Scenery className="absolute inset-0" />
              </motion.div>
            )}
          </AnimatePresence>

          <div className={`@container relative mx-auto max-w-6xl px-8 pb-7 transition-[padding] duration-500 ${scenery ? "pt-44" : "pt-7"}`}>
            <TermsGate />
            <Suspense fallback={<ScreenSkeleton />}>
              <AnimatePresence mode="wait">
                <PageTransition key={slot}>
                  <ScreenBoundary where={slot}>
                    {slot === "diario" && <DiaryScreen go={setSlot} />}
                    {slot === "foco" && <StudyScreen />}
                    {slot === "sala" && <ClassroomScreen />}
                    {slot === "materias" && <SubjectsScreen />}
                    {slot === "mundo" && <WorldScreen />}
                    {slot === "config" && <SettingsScreen />}
                    {slot === "comunidade" && (community ? <CommunityScreen /> : <CommunityLogin onCancel={back} />)}
                    {slot === "admin" && account.admin && <AdminScreen />}
                  </ScreenBoundary>
                </PageTransition>
              </AnimatePresence>
            </Suspense>
          </div>
        </main>
      </div>
      <Toaster />
      <LevelUpOverlay />
      <AnnouncementPopup />
      <CloudNoticeHost />
      <AiConsentHost />
      <LegalHost />
      <SignInHost />
      <BetaWelcome />
      <MfaGate signedIn={account.signedIn} userId={account.id} />
      <SignupGate signedIn={account.signedIn} userId={account.id} />
      <CropHost />
      <ExternalLinkHost />
      <ConfirmHost />
      {tour && (
        <Tour
          go={setSlot}
          onClose={() => {
            setTour(false);
            saveFlag("tour_done", true);
          }}
        />
      )}
    </>
  );
}

/** Comunidade sem conta: abre o popup de login; fechar volta para a tela anterior. */
function CommunityLogin({ onCancel }: { onCancel: () => void }) {
  useEffect(() => {
    let live = true;
    void requireSignIn("A comunidade é grátis: entre ou crie sua conta para participar.").then((ok) => {
      if (live && !ok) onCancel();
    });
    return () => {
      live = false;
    };
  }, [onCancel]);
  return <ScreenSkeleton />;
}
