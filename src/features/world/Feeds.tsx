// SPDX-License-Identifier: AGPL-3.0-only
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { commands, type Feed } from "@/lib/bindings";
import { errorMessage } from "@/lib/utils";

/** Feeds RSS das notícias: ligar, remover, adicionar. Fica no Mundo → Notícias → Fontes (antes, numa aba da Config). */
export function Feeds({ onChanged }: { onChanged?: () => void }) {
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(() => {
    commands.listFeeds().then(setFeeds, (e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      setError("");
      load();
      onChanged?.();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <section className="space-y-3">
      <p className="text-sm text-muted-foreground">Desligado, o feed para de ser lido; o que já chegou continua na lista.</p>
      <ul className="divide-y divide-border">
        {feeds.map((f) => (
          <li key={f.id} className="flex items-center gap-3 py-2">
            <Switch checked={f.active} onCheckedChange={(v) => void run(() => commands.setFeedActive(f.id, v))} aria-label={`Ativar ${f.name}`} />
            <div className="min-w-0 flex-1">
              <p className="truncate">{f.name}</p>
              <p className="truncate text-xs text-muted-foreground">{f.url}</p>
            </div>
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void run(() => commands.deleteFeed(f.id))}>
              Remover
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => commands.addFeed(name || url, url).then(() => (setName(""), setUrl(""))));
        }}
      >
        <Input className="w-40" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome" aria-label="Nome do feed" />
        <Input className="min-w-60 flex-1" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://site.com/feed" aria-label="URL do feed" />
        <Button type="submit" disabled={!url}>
          Adicionar
        </Button>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </section>
  );
}
