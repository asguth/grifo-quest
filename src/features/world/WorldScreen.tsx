import { useState } from "react";
import { Newspaper, Trophy } from "lucide-react";
import { SectionTabs } from "@/components/SectionTabs";
import { ContestTracker } from "./ContestTracker";
import { NewsBoard } from "./NewsBoard";
import { getWorldTab, setWorldTab, type WorldTab } from "./tabRequest";
import { useAppEvent } from "@/lib/bus";

type Tab = WorldTab;

export default function WorldScreen() {
  const [tab, setTabState] = useState<Tab>(getWorldTab);
  const setTab = (t: Tab) => {
    setWorldTab(t);
    setTabState(t);
  };
  useAppEvent("worldTab", (t) => {
    if (t === "news" || t === "contests") setTabState(t);
  });
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <h1 className="retro text-sm text-primary">Mundo</h1>
      <SectionTabs
        label="Seções do Mundo"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "news", label: "Notícias", icon: Newspaper },
          { id: "contests", label: "Concursos", icon: Trophy },
        ]}
      />
      {tab === "news" && <NewsBoard />}
      {tab === "contests" && <ContestTracker />}
    </div>
  );
}
