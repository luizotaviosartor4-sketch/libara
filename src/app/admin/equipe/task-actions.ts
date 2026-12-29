"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { dayToDue, TASK_PRIORITIES, TASK_STATUSES } from "@/lib/tasks";
import { optionalId, optionalText } from "@/lib/validation/admin";
import { fieldErrors } from "@/lib/validation/schemas";

const DENIED = "Tarefa não encontrada ou sem permissão para alterá-la.";

const taskSchema = z.object({
  title: z.string().trim().min(2, "Descreva a tarefa").max(200, "Máximo de 200 caracteres"),
  description: optionalText(2000),
  priority: z.enum(TASK_PRIORITIES, "Prioridade inválida"),
  due: z.string().transform((v, ctx) => {
    const due = v ? dayToDue(v) : null;
    if (v && !due) { ctx.addIssue({ code: "custom", message: "Data inválida" }); return z.NEVER; }
    return due;
  }),
  assignee_id: optionalId,
});

/** Cria (sem "id") ou altera uma tarefa. Só quem gerencia tarefas escolhe outra pessoa; o banco confere. */
export async function saveTaskAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireStaff();
  const values = textValues(formData);
  const parsed = taskSchema.safeParse({ description: "", due: "", assignee_id: "", ...values });
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const { due, assignee_id, ...task } = parsed.data;
  const assignee = can(session, "tasks.manage") && assignee_id ? { assignee_id } : {};
  const supabase = await createClient();

  if (values.id) {
    const status = z.enum(TASK_STATUSES).safeParse(values.status);
    if (!status.success || !z.string().uuid().safeParse(values.id).success) return { error: DENIED, values };
    const { data, error } = await supabase.from("tasks").update({ ...task, ...assignee, due_at: due, status: status.data }).eq("id", values.id).select("id");
    if (error) return { error: dbErrorMessage(error), values };
    if (!data.length) return { error: DENIED, values };
  } else {
    const related = z.object({ related_type: z.enum(["lead", "customer", "supplier", "supplier_lead"]), related_id: z.string().uuid() }).safeParse(values);
    if (values.related_type && !related.success) return { error: "Não foi possível ligar a tarefa a este cadastro.", values };
    const { error } = await supabase.from("tasks").insert({ ...task, ...assignee, due_at: due, ...(related.success && related.data) });
    if (error) return { error: dbErrorMessage(error), values };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: values.id ? "Tarefa atualizada." : "Tarefa criada." };
}

export async function setTaskDoneAction(id: string, done: boolean): Promise<ActionState> {
  await requireStaff();
  if (!z.string().uuid().safeParse(id).success) return { error: DENIED };
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").update({ status: done ? "done" : "todo" }).eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: DENIED };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function deleteTaskAction(id: string): Promise<ActionState> {
  await requireStaff();
  if (!z.string().uuid().safeParse(id).success) return { error: DENIED };
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").delete().eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: "Só quem criou a tarefa ou gerencia tarefas pode excluí-la." };
  revalidatePath("/admin", "layout");
  return { ok: true };
}
