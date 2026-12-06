// SPDX-License-Identifier: AGPL-3.0-only
// Lista de usuários da tela Admin: busca (e-mail, @ ou nome), filtros por situação e páginas de 50.
// Celular e nascimento não aparecem (só se o cadastro está completo).

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Loader2, Search, ShieldCheck } from "lucide-react";
import { PersonPhoto } from "@/components/PersonPhoto";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { userSituation, type AdminUsers, type UserFilter } from "@/lib/adminMetrics";
import { rest } from "@/lib/cloud";
import { formatCoins } from "@/lib/cloudAi";
import { ago, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const PAGE = 50;
const FILTERS: [UserFilter, string][] = [
  ["todos", "Todos"],
  ["ativos_7d", "Ativos 7 dias"],
  ["teste", "Em teste"],
  ["pagantes", "Pagantes"],
  ["gratis", "Grátis"],
  ["incompletos", "Incompletos"],
];
const TONE = {
  primary: "bg-primary/15 text-primary",
  success: "bg-success/15 text-success",
  warning: "bg-amber-500/15 text-amber-500",
  muted: "bg-secondary text-muted-foreground",
} as const;

export function UsersTab() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<UserFilter>("todos");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<AdminUsers | null>(null);
  const [loading, setLoading] = useState(false);

  // espera a pessoa parar de digitar
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim());
      setPage(0);
    }, 350);
    return () => {
      clearTimeout(t);
    };
  }, [query]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    rest<AdminUsers>("rpc/admin_users", { method: "POST", body: { p_busca: search, p_filtro: filter, p_limite: PAGE, p_pagina: page } })
      .then(
        (d) => {
          if (live) setData(d);
        },
        toastError,
      )
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [search, filter, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;
  const copy = (email: string) =>
    void navigator.clipboard.writeText(email).then(
      () => toast("E-mail copiado", "success"),
      () => toast("Não deu para copiar", "error"),
    );

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-soft">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por e-mail, @ ou nome" className="h-9 pl-9" aria-label="Buscar usuários" />
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filtro">
          {FILTERS.map(([id, label]) => (
            <Button
              key={id}
              size="sm"
              variant={filter === id ? "default" : "ghost"}
              onClick={() => {
                setFilter(id);
                setPage(0);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{data ? `${data.total.toLocaleString("pt-BR")} ${data.total === 1 ? "conta" : "contas"}` : " "}</span>
        {loading && <Loader2 className="size-4 animate-spin" />}
      </div>

      <div className="overflow-x-auto">
        {/* recuo nas pontas: o destaque da linha (hover) não encosta na foto nem no texto */}
        <table className="w-full min-w-[760px] border-separate border-spacing-x-0 border-spacing-y-1 text-sm [&_td:first-child]:pl-3 [&_td:last-child]:pr-3 [&_th:first-child]:pl-3 [&_th:last-child]:pr-3">
          <thead>
            <tr className="text-left text-xs text-muted-foreground [&>th]:border-b [&>th]:border-border">
              <th className="py-2 pr-3 font-medium">Pessoa</th>
              <th className="py-2 pr-3 font-medium">E-mail</th>
              <th className="py-2 pr-3 font-medium">Situação</th>
              <th className="py-2 pr-3 text-right font-medium">Moedas</th>
              <th className="py-2 pr-3 font-medium">Criou</th>
              <th className="py-2 font-medium">Último acesso</th>
            </tr>
          </thead>
          <tbody>
            {data?.usuarios.map((u) => {
              const s = userSituation(u);
              return (
                <tr
                  key={u.id}
                  // fundo nas células (a linha não aceita borda arredondada; `border-separate` porque no `collapse` o raio é ignorado).
                  // Sem divisória: o espaço de 4 px entre linhas separa, e o destaque não encosta no cabeçalho.: pontas arredondadas como o resto do app
                  className="[&>td]:transition-colors hover:[&>td]:bg-secondary/40 [&>td:first-child]:rounded-l-lg [&>td:last-child]:rounded-r-lg"
                >
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2.5">
                      <PersonPhoto p={{ id: u.id, display_name: u.display_name ?? u.email ?? "?", photo_url: u.photo_url }} size={30} />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1 truncate font-medium">
                          {u.display_name ?? "—"}
                          {u.admin && <ShieldCheck className="size-3.5 shrink-0 text-primary" aria-label="Admin" />}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{u.handle && !u.handle.startsWith("grifo_") ? `@${u.handle}` : "sem @"}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2 pr-3">
                    {u.email && (
                      <button type="button" className="group flex max-w-64 items-center gap-1.5 text-left" title="Copiar e-mail" onClick={() => copy(u.email ?? "")}>
                        <span className="truncate">{u.email}</span>
                        <Copy className="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100" />
                      </button>
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    <span className={cn("inline-block rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap", TONE[s.tone])}>{s.label}</span>
                    {u.valendo && u.current_period_end && <span className="block text-[11px] text-muted-foreground">até {formatDate(u.current_period_end)}</span>}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{u.valendo ? formatCoins(u.moedas) : "—"}</td>
                  <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">{formatDate(u.created_at)}</td>
                  <td className="py-2 whitespace-nowrap text-muted-foreground">{u.last_seen_at ? ago(u.last_seen_at) : "nunca"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {data && data.usuarios.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Ninguém encontrado.</p>}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button size="sm" variant="ghost" disabled={page === 0 || loading} onClick={() => setPage((p) => p - 1)} aria-label="Página anterior">
            <ChevronLeft />
          </Button>
          <span className="tabular-nums text-muted-foreground">
            {page + 1} de {pages}
          </span>
          <Button size="sm" variant="ghost" disabled={page + 1 >= pages || loading} onClick={() => setPage((p) => p + 1)} aria-label="Próxima página">
            <ChevronRight />
          </Button>
        </div>
      )}
    </section>
  );
}
