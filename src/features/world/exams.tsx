import { DatePicker } from "@/components/DatePicker";
import { useCallback, useEffect, useState } from "react";
import { toast, toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { commands, type Contest_Serialize as Contest, type Exam_Serialize as Exam, type ExamInput_Deserialize as ExamInput } from "@/lib/bindings";
import { sfx } from "@/lib/sound";
import { warn } from "@/lib/utils";
import { confirmAction } from "@/components/ConfirmDialog";
import { formatDate } from "@/lib/format";

/** Provas marcadas (a mais próxima primeiro), com criar e apagar. Erros viram aviso. */
export function useExams() {
  const [exams, setExams] = useState<Exam[]>([]);
  const reload = useCallback(() => void commands.listExams().then(setExams, toastError), []);
  useEffect(reload, [reload]);

  const remove = async (id: number) => {
    try {
      await commands.deleteExam(id);
      reload();
    } catch (e) {
      toastError(e);
    }
  };
  return { exams, reload, remove };
}

/** Marca uma prova. `true` se deu certo (a contagem regressiva já aparece no Início). */
export async function createExam(input: ExamInput): Promise<boolean> {
  try {
    await commands.createExam(input);
    sfx("coin");
    return true;
  } catch (e) {
    toastError(e);
    return false;
  }
}

/** A prova mais próxima (preenche cargo e banca do importador de edital). Carrega quando `active`. */
export function useNextExam(active = true) {
  const [exam, setExam] = useState<Exam | null>(null);
  useEffect(() => {
    if (active) void commands.listExams().then((e) => setExam(e[0] ?? null), (e) => warn("ler as provas", e));
  }, [active]);
  return exam;
}

const EMPTY = { name: "", exam_date: "", banca: "", role: "" };

/** Formulário de uma linha para marcar prova. */
export function ExamForm({ onCreated }: { onCreated: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await createExam({ name: form.name, exam_date: form.exam_date, banca: form.banca || null, role: form.role || null })) {
      setForm(EMPTY);
      onCreated();
    }
  }

  return (
    // container próprio: o formulário também aparece no assistente inicial, fora da área principal
    <form onSubmit={submit} className="@container">
      <div className="grid gap-2 @2xl:grid-cols-[minmax(0,1.4fr)_150px_minmax(0,1fr)_minmax(0,1fr)_auto]">
      <Input value={form.name} onChange={set("name")} placeholder="Prova (ex.: TRT-2)" aria-label="Nome da prova" />
      <DatePicker value={form.exam_date} onChange={(v) => setForm({ ...form, exam_date: v })} placeholder="Data da prova" aria-label="Data da prova" />
      <Input value={form.banca} onChange={set("banca")} placeholder="Banca" aria-label="Banca" />
      <Input value={form.role} onChange={set("role")} placeholder="Cargo" aria-label="Cargo" />
      <Button type="submit" disabled={!form.name || !form.exam_date}>
        Adicionar
      </Button>
      </div>
    </form>
  );
}

/** Rastreador: uma IA com busca na web (Claude ou ChatGPT) pesquisa concursos da área (1–3 min). */
export function useContestSearch(onFound: () => void) {
  const [searching, setSearching] = useState(false);
  async function search() {
    setSearching(true);
    try {
      const { new: n, by } = await commands.searchContests();
      toast(n > 0 ? `${by} encontrou ${n} concursos novos` : `${by} não achou nada novo por enquanto`, n > 0 ? "success" : "info");
      onFound();
    } catch (e) {
      toastError(e);
    } finally {
      setSearching(false);
    }
  }
  return { searching, search };
}

/** Segue/deixa de seguir um concurso. `true` se mudou. */
export async function toggleFollow(c: Contest): Promise<boolean> {
  sfx(c.followed ? "nav" : "coin");
  try {
    await commands.setContestFollowed(c.id, !c.followed);
    return true;
  } catch (e) {
    toastError(e);
    return false;
  }
}

/** Matérias → Provas: marcar e apagar provas (a mais próxima conta os dias no Início). */
export function ExamList() {
  const { exams, reload, remove } = useExams();
  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-4">
        <ExamForm onCreated={reload} />
      </div>
      <ul className="space-y-2">
        {exams.map((e) => (
          <li key={e.id} className="flex items-center gap-4 rounded-2xl border border-border bg-card p-3">
            <span className={`retro w-16 text-center text-lg ${e.days_left < 0 ? "text-muted-foreground" : "text-primary"}`}>{e.days_left < 0 ? "✓" : e.days_left}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{e.name}</p>
              <p className="text-xs text-muted-foreground">
                {[formatDate(e.exam_date), e.banca, e.role].filter(Boolean).join(" · ")}
                {e.days_left >= 0 && ` · ${e.days_left === 1 ? "falta 1 dia" : `faltam ${e.days_left} dias`}`}
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => void confirmAction(`Apagar a prova "${e.name}"?`).then((yes) => {
                if (yes) void remove(e.id);
              })}
            >
              Apagar
            </Button>
          </li>
        ))}
        {exams.length === 0 && <li className="text-sm text-muted-foreground">Nenhuma prova marcada. Marque a data e o Início conta os dias.</li>}
      </ul>
    </section>
  );
}
