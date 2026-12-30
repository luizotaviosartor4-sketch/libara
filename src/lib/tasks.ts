import { endOfToday } from "./crm/leads";

/** Regras e rótulos das tarefas (sem acesso ao banco: testável). */
export const TASK_STATUSES = ["todo", "in_progress", "done", "cancelled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = { todo: "A fazer", in_progress: "Em andamento", done: "Concluída", cancelled: "Cancelada" };

export const TASK_PRIORITIES = ["urgent", "high", "medium", "low"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const TASK_PRIORITY_LABEL: Record<TaskPriority, string> = { urgent: "Urgente", high: "Alta", medium: "Média", low: "Baixa" };

export type Task = {
  id: string; title: string; description: string | null; status: TaskStatus; priority: TaskPriority;
  assignee_id: string; created_by: string | null; due_at: string | null;
  related: { href: string; name: string; side: "buyer" | "supplier" } | null;
};

export const TASK_GROUPS = ["overdue", "today", "next", "someday", "closed"] as const;
export type TaskGroup = (typeof TASK_GROUPS)[number];
export const TASK_GROUP_LABEL: Record<TaskGroup, string> = {
  overdue: "Atrasadas", today: "Para hoje", next: "Próximos dias", someday: "Sem prazo", closed: "Encerradas nos últimos 7 dias",
};

export function taskGroup(task: Pick<Task, "status" | "due_at">, now = new Date()): TaskGroup {
  if (task.status === "done" || task.status === "cancelled") return "closed";
  if (!task.due_at) return "someday";
  const due = new Date(task.due_at);
  return due < now ? "overdue" : due <= endOfToday(now) ? "today" : "next";
}

/** Prazo primeiro; no mesmo prazo, a mais importante. */
export function sortTasks<T extends Pick<Task, "due_at" | "priority">>(tasks: T[]): T[] {
  const due = (t: T) => (t.due_at ? Date.parse(t.due_at) : Infinity);
  return [...tasks].sort((a, b) => (due(a) === due(b) ? 0 : due(a) - due(b)) || TASK_PRIORITIES.indexOf(a.priority) - TASK_PRIORITIES.indexOf(b.priority));
}

// O prazo é um dia inteiro, em Brasília (sempre UTC-3).
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });
export const dayOf = (date: Date | string) => dayFmt.format(new Date(date));
export const dayAfter = (days: number, now = new Date()) => dayOf(new Date(now.getTime() + days * 86_400_000));
export function dayToDue(day: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(`${day}T23:59:59-03:00`);
  // "2026-02-31" viraria 3 de março.
  return Number.isNaN(date.getTime()) || dayOf(date) !== day ? null : date.toISOString();
}

export function dueLabel(due: string, now = new Date()): string {
  const day = dayOf(due);
  if (day === dayOf(now)) return "Hoje";
  if (day === dayAfter(1, now)) return "Amanhã";
  if (day === dayAfter(-1, now)) return "Ontem";
  const [y, m, d] = day.split("-");
  return y === dayOf(now).slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${y}`;
}
