"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { localDateTimeToISO } from "@/lib/crm/leads";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/schemas";
import { evaluationSchema, negotiationSchema, supplierSchema } from "@/lib/validation/suppliers";

const uuid = z.string().uuid();
const DENIED = "Registro não encontrado ou sem permissão para alterá-lo.";

/** Cria (sem "id") ou altera um fornecedor, junto com os segmentos. */
export async function saveSupplierAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("suppliers.write");
  const values = textValues(formData);
  const parsed = supplierSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const id = values.id ? uuid.safeParse(values.id) : null;
  const segments = z.array(uuid).max(50).safeParse(formData.getAll("segments"));
  if ((id && !id.success) || !segments.success) return { error: DENIED, values };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_supplier", {
    // O gerador de tipos não marca parâmetros que aceitam nulo.
    p_id: (id?.data ?? null) as string, p_data: parsed.data, p_segments: segments.data,
  });
  if (error?.code === "23505") return { fields: { document: "Já existe um fornecedor com este documento" }, values };
  if (error) return { error: dbErrorMessage(error, { "23503": "Um dos segmentos não existe mais. Recarregue a página." }), values };
  revalidatePath("/admin", "layout");
  redirect(`/admin/fornecedores/${data}`);
}

/** Fornecedor inativo sai da lista principal, mas o histórico continua guardado. */
export async function setSupplierActiveAction(id: string, active: boolean): Promise<ActionState> {
  await requireStaff("suppliers.write");
  if (!uuid.safeParse(id).success) return { error: DENIED };
  const supabase = await createClient();
  const { data, error } = await supabase.from("suppliers").update({ active }).eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: DENIED };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function saveNegotiationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("suppliers.write");
  const values = textValues(formData);
  const supabase = await createClient();
  const editing = Boolean(values.id);
  let current: { next_action_at: string | null } | null = null;
  if (editing) {
    if (!uuid.safeParse(values.id).success) return { error: DENIED, values };
    current = (await supabase.from("supplier_negotiations").select("next_action_at").eq("id", values.id!).maybeSingle()).data;
    if (!current) return { error: DENIED, values };
  } else if (!uuid.safeParse(values.supplier_id).success) return { error: DENIED, values };

  // Só a data nova precisa estar no futuro: um retorno já atrasado pode continuar como está.
  const sent = localDateTimeToISO(values.next_action_at ?? "");
  const kept = sent && current?.next_action_at && sent.slice(0, 16) === new Date(current.next_action_at).toISOString().slice(0, 16) ? current.next_action_at : null;
  const parsed = negotiationSchema.safeParse({ ...values, ...((kept || values.status !== "open") && { next_action_at: "" }) });
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const row = { ...parsed.data, ...(kept && parsed.data.status === "open" && { next_action_at: kept }) };

  const { data, error } = editing
    ? await supabase.from("supplier_negotiations").update(row).eq("id", values.id!).select("id")
    : await supabase.from("supplier_negotiations").insert({ ...row, supplier_id: values.supplier_id! }).select("id");
  if (error) return { error: dbErrorMessage(error, { "23503": DENIED }), values };
  if (!data.length) return { error: DENIED, values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: editing ? "Negociação atualizada." : "Negociação registrada." };
}

export async function saveEvaluationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("suppliers.write");
  const values = textValues(formData);
  const supplier = uuid.safeParse(values.supplier_id);
  if (!supplier.success) return { error: DENIED, values };
  const parsed = evaluationSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const supabase = await createClient();
  const { error } = await supabase.from("supplier_evaluations").insert({ ...parsed.data, supplier_id: supplier.data });
  if (error) return { error: dbErrorMessage(error, { "23503": DENIED }), values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Avaliação registrada." };
}
