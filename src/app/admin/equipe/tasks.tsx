"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useOptimistic, useRef, useState } from "react";
import { CalendarDays, Check, Plus } from "lucide-react";
import { Alert, Button, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { SideIcon, SIDES } from "@/components/ui/side";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import { useSlide } from "@/components/ui/use-slide";
import type { ActionState } from "@/lib/actions/result";
import {
  dayAfter, dayOf, dueLabel, sortTasks, TASK_GROUP_LABEL, TASK_GROUPS, TASK_PRIORITIES, TASK_PRIORITY_LABEL, TASK_STATUS_LABEL,
  TASK_STATUSES, taskGroup, type Task,
} from "@/lib/tasks";
import { cn } from "@/lib/utils/format";
import type { Option } from "../aquisicao/options";
import { deleteTaskAction, saveTaskAction, setTaskDoneAction } from "./task-actions";

type Props = {
  tasks: Task[]; me: string; team: Option[]; canManage: boolean;
  /** Tarefas novas ficam ligadas a este cadastro. */
  related?: { type: "lead" | "customer" | "supplier" | "supplier_lead"; id: string };
  /** Na ficha, a lista vem dentro de um cartão e sem mensagem grande quando vazia. */
  compact?: boolean;
};

export function Tasks({ tasks, me, team, canManage, related, compact }: Props) {
  const [changes, change] = useOptimistic<{ id: string; done: boolean }[], { id: string; done: boolean }>([], (list, c) => [...list, c]);
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [notice, setNotice] = useState<(Notice & { undo?: Task }) | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const capture = useSlide(root, changes);
  const person = new Map(team.map((p) => [p.id, p.name]));

  const target = new Map(changes.map((c) => [c.id, c.done]));
  const shown = tasks.map((t): Task => (target.has(t.id) ? { ...t, status: target.get(t.id) ? "done" : "todo" } : t));
  const groups = TASK_GROUPS.map((group) => {
    const items = shown.filter((t) => taskGroup(t) === group);
    return { group, items: group === "closed" ? items : sortTasks(items) };
  }).filter((g) => g.items.length);
  const open = shown.some((t) => t.status === "todo" || t.status === "in_progress");

  function toggle(task: Task, done: boolean) {
    setNotice(null);
    capture();
    startTransition(async () => {
      change({ id: task.id, done });
      const result = await setTaskDoneAction(task.id, done).catch((): ActionState => ({ error: "Sem conexão. A tarefa não foi alterada." }));
      startTransition(() => setNotice(result.ok
        ? { key: Date.now(), text: done ? `Concluída: ${task.title}` : `Voltou para a lista: ${task.title}`, undo: done ? task : undefined }
        : { key: Date.now(), error: true, text: result.error ?? "Não foi possível salvar." }));
    });
  }

  const list = (
    <>
      {!open && (compact
        ? <p className="py-2 text-sm text-neutral-600">Nenhuma tarefa em aberto.</p>
        : (
          <Card className="overflow-hidden px-6 py-10 text-center">
            <span aria-hidden className="brand-surface animate-pop mx-auto grid h-20 w-20 place-items-center rounded-3xl"><Check className="animate-dot-drop h-10 w-10 text-accent-500" strokeWidth={3} /></span>
            <h2 className="mt-5 text-lg font-semibold text-navy-950">{shown.length ? "Tudo feito por aqui" : "Nenhuma tarefa ainda"}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">Anote o que precisa ser feito, escolha o prazo e marque quando terminar.</p>
            <Button className="mt-5" onClick={() => setEditing("new")}>Criar tarefa</Button>
          </Card>
        ))}
      {groups.map(({ group, items }) => (
        <section key={group} aria-label={TASK_GROUP_LABEL[group]}>
          <h2 className={cn("mb-2 flex items-center gap-2 text-sm font-semibold", group === "overdue" ? "text-red-700" : "text-neutral-700")}>
            {TASK_GROUP_LABEL[group]} <span className="font-normal tabular-nums text-neutral-500">{items.length}</span>
          </h2>
          <ul className="grid grid-cols-1 gap-2">
            {items.map((t) => (
              <TaskRow key={t.id} task={t} editable={canManage || t.assignee_id === me} who={t.assignee_id === me ? null : person.get(t.assignee_id) ?? "Outra pessoa"}
                onToggle={(done) => toggle(t, done)} onOpen={() => setEditing(tasks.find((x) => x.id === t.id)!)} />
            ))}
          </ul>
        </section>
      ))}
    </>
  );

  return (
    <div ref={root}>
      {compact ? (
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold text-navy-950">Tarefas</h2>
            <Button size="sm" variant="outline" onClick={() => setEditing("new")}><Plus aria-hidden className="h-4 w-4" /> Nova tarefa</Button>
          </div>
          <div className="mt-3 space-y-5">{list}</div>
        </Card>
      ) : (
        <div className="space-y-6">
          {shown.length > 0 && <Button size="lg" className="w-full sm:w-auto" onClick={() => setEditing("new")}><Plus aria-hidden className="h-5 w-5" /> Nova tarefa</Button>}
          {list}
        </div>
      )}
      {editing && (
        <TaskSheet key={editing === "new" ? "new" : editing.id} task={editing === "new" ? null : editing} me={me} team={team} canManage={canManage} related={related}
          onClose={() => setEditing(null)} onSaved={(text) => { setEditing(null); setNotice({ key: Date.now(), text }); }} />
      )}
      <Toast notice={notice} onClose={() => setNotice(null)}>
        {notice?.undo && <Button size="sm" variant="outlineInverted" onClick={() => toggle(notice.undo!, false)}>Desfazer</Button>}
      </Toast>
    </div>
  );
}

function TaskRow({ task: t, editable, who, onToggle, onOpen }: { task: Task; editable: boolean; who: string | null; onToggle: (done: boolean) => void; onOpen: () => void }) {
  const closed = t.status === "done" || t.status === "cancelled";
  const group = taskGroup(t);
  return (
    <li data-slide={t.id} className={cn("flex items-start gap-1 rounded-2xl border border-neutral-200/80 bg-white p-1.5 shadow-sm transition-shadow hover:shadow-md", closed && "bg-neutral-50 shadow-none")}>
      <button type="button" role="checkbox" aria-checked={t.status === "done"} disabled={!editable || t.status === "cancelled"} aria-label={`Concluir: ${t.title}`}
        onClick={() => onToggle(t.status !== "done")} className="group grid h-11 w-11 shrink-0 place-items-center disabled:opacity-40">
        <span className={cn("grid h-6 w-6 place-items-center rounded-lg border-2 transition duration-300 ease-[var(--ease-spring)] group-active:scale-75",
          t.status === "done" ? "rotate-[360deg] border-accent-500 bg-accent-500" : "border-neutral-300 group-hover:border-accent-600")}>
          {t.status === "done" && <Check aria-hidden className="animate-pop h-4 w-4 text-navy-950" strokeWidth={3.5} />}
        </span>
      </button>
      <div className="min-w-0 flex-1 py-2.5 pr-2">
        <button type="button" disabled={!editable} onClick={onOpen}
          className={cn("block w-full break-words text-left font-medium leading-snug transition-colors duration-300 enabled:hover:underline", closed ? "text-neutral-500 line-through" : "text-navy-950")}>{t.title}</button>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-600">
          {/* O dia pode virar entre o servidor e o navegador: não é erro. */}
          {t.due_at && <span suppressHydrationWarning className={cn("inline-flex items-center gap-1", group === "overdue" && "font-medium text-red-700", group === "today" && "font-medium text-amber-800")}><CalendarDays aria-hidden className="h-3.5 w-3.5" />{dueLabel(t.due_at)}</span>}
          {!closed && (t.priority === "urgent" || t.priority === "high") && <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", t.priority === "urgent" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800")}>{TASK_PRIORITY_LABEL[t.priority]}</span>}
          {(t.status === "in_progress" || t.status === "cancelled") && <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">{TASK_STATUS_LABEL[t.status]}</span>}
          {who && <span>{who}</span>}
          {t.related && <Link href={t.related.href} className="inline-flex items-center gap-1.5 break-words font-medium text-accent-700 hover:underline"><SideIcon side={t.related.side} className="h-5 w-5 rounded-md" /><span className="sr-only">{SIDES[t.related.side].one}: </span>{t.related.name}</Link>}
        </p>
      </div>
    </li>
  );
}

function TaskSheet({ task, me, team, canManage, related, onClose, onSaved }: {
  task: Task | null; me: string; team: Option[]; canManage: boolean; related?: Props["related"]; onClose: () => void; onSaved: (text: string) => void;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveTaskAction, {});
  const [due, setDue] = useState(task?.due_at ? dayOf(task.due_at) : "");
  const [asking, setAsking] = useState(false);
  const [failure, setFailure] = useState("");
  const err = state.fields ?? {};
  useEffect(() => { if (state.ok) onSaved(state.message!); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- só quando salva

  // Envio manual: com action={...} o React reiniciaria os campos quando há erro.
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  function remove() {
    startTransition(async () => {
      const result = await deleteTaskAction(task!.id).catch((): ActionState => ({ error: "Sem conexão. A tarefa não foi excluída." }));
      startTransition(() => (result.ok ? onSaved("Tarefa excluída.") : setFailure(result.error!)));
    });
  }

  return (
    <Sheet title={task ? "Tarefa" : "Nova tarefa"} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {(state.error || failure) && <Alert tone="error">{state.error || failure}</Alert>}
        {task && <input type="hidden" name="id" value={task.id} />}
        {related && !task && <><input type="hidden" name="related_type" value={related.type} /><input type="hidden" name="related_id" value={related.id} /></>}
        <Field label="O que precisa ser feito" htmlFor="task-title" error={err.title}>
          <Input id="task-title" name="title" defaultValue={task?.title} maxLength={200} autoFocus={!task} placeholder="Enviar tabela de preços" aria-invalid={Boolean(err.title)} />
        </Field>
        <Field label="Prazo" htmlFor="task-due" error={err.due}>
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {([["Hoje", 0], ["Amanhã", 1], ["Em 7 dias", 7]] as const).map(([label, days]) => {
                const on = due === dayAfter(days);
                return <button key={label} type="button" aria-pressed={on} onClick={() => setDue(on ? "" : dayAfter(days))}
                  className={cn("h-9 rounded-full px-4 text-sm font-medium transition active:scale-95", on ? "bg-navy-950 text-white" : "bg-neutral-100 text-neutral-800 hover:bg-neutral-200")}>{label}</button>;
              })}
            </div>
            <Input id="task-due" name="due" type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-invalid={Boolean(err.due)} />
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Prioridade" htmlFor="task-priority" error={err.priority}>
            <Select id="task-priority" name="priority" defaultValue={task?.priority ?? "medium"}>
              {TASK_PRIORITIES.map((p) => <option key={p} value={p}>{TASK_PRIORITY_LABEL[p]}</option>)}
            </Select>
          </Field>
          {task && (
            <Field label="Situação" htmlFor="task-status">
              <Select id="task-status" name="status" defaultValue={task.status}>
                {TASK_STATUSES.map((s) => <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>)}
              </Select>
            </Field>
          )}
          {canManage && (
            <Field label="Responsável" htmlFor="task-assignee" error={err.assignee_id} className={task ? "col-span-2" : ""}>
              <Select id="task-assignee" name="assignee_id" defaultValue={!task ? me : team.some((p) => p.id === task.assignee_id) ? task.assignee_id : ""}>
                {/* Pessoa desativada: exige escolher outra em vez de trocar sem avisar. */}
                {task && !team.some((p) => p.id === task.assignee_id) && <option value="">Escolha uma pessoa ativa</option>}
                {team.map((p) => <option key={p.id} value={p.id}>{p.name}{p.id === me ? " (você)" : ""}</option>)}
              </Select>
            </Field>
          )}
        </div>
        <Field label="Detalhes" htmlFor="task-description" error={err.description}>
          <textarea id="task-description" name="description" rows={2} defaultValue={task?.description ?? ""} className={inputClass} />
        </Field>
        <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : task ? "Salvar" : "Criar tarefa"}</Button>
        {task && (canManage || task.created_by === me) && (asking ? (
          <div className="animate-enter flex items-center gap-2 text-sm">
            <span className="flex-1 text-neutral-700">Excluir de vez?</span>
            <Button type="button" variant="danger" size="sm" onClick={remove}>Excluir</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setAsking(false)}>Não</Button>
          </div>
        ) : <Button type="button" variant="ghost" className="w-full text-red-700" onClick={() => setAsking(true)}>Excluir tarefa</Button>)}
      </form>
    </Sheet>
  );
}
