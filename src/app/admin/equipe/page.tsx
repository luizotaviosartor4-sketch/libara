import type { Metadata } from "next";
import { FloatingSquares } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { taskGroup } from "@/lib/tasks";
import { leadOptions } from "../aquisicao/options";
import { FilterSelect } from "../funil/filter-select";
import { loadTasks, TASK_LIMIT } from "./task-data";
import { Tasks } from "./tasks";
import { TeamTabs } from "./team-tabs";

export const metadata: Metadata = { title: "Tarefas" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff();
  const manages = can(session, "tasks.manage");
  const asked = (await searchParams).responsavel;
  // Vazio = as minhas; "todas" ou uma pessoa só para quem gerencia tarefas.
  const who = manages && typeof asked === "string" && (asked === "todas" || /^[0-9a-f-]{36}$/i.test(asked)) ? asked : "";
  const assignee = who === "todas" ? undefined : who || session.userId;

  const [{ tasks, openTotal }, { team }] = await Promise.all([loadTasks({ assignee }), leadOptions({ owner: assignee })]);
  const count = (group: string) => tasks.filter((t) => taskGroup(t) === group).length;
  const [overdue, today] = [count("overdue"), count("today")];
  const summary = overdue || today
    ? [overdue && `${overdue} ${overdue === 1 ? "atrasada" : "atrasadas"}`, today && `${today} para hoje`].filter(Boolean).join(" · ")
    : openTotal ? "Nada atrasado e nada para hoje." : "Nenhuma tarefa em aberto.";

  return (
    <div className="space-y-6">
      <TeamTabs active="tarefas" />
      <section className="brand-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
        <FloatingSquares />
        <div className="stagger-list relative">
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Tarefas</h1>
          <p className="mt-1.5 text-sm text-navy-100">{summary}</p>
          {manages && (
            <div className="mt-5 max-w-xs">
              <FilterSelect path="/admin/equipe" name="responsavel" label="Mostrar" all="Minhas tarefas" value={who}
                options={[{ id: "todas", name: "Toda a equipe" }, ...team.filter((p) => p.id !== session.userId)]} />
            </div>
          )}
        </div>
      </section>
      <Tasks tasks={tasks} me={session.userId} team={team} canManage={manages} />
      {openTotal > TASK_LIMIT && <p className="text-center text-sm text-neutral-600">Mostrando as {TASK_LIMIT} primeiras de {openTotal.toLocaleString("pt-BR")}. Escolha uma pessoa para ver menos.</p>}
    </div>
  );
}
