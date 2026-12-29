"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fullLeadSchema, newFullLeadSchema } from "@/lib/validation/acquisition";
import { activitySchema, convertSchema, documentError, stageSchema } from "@/lib/validation/leads";
import { fieldErrors } from "@/lib/validation/schemas";

const DENIED = "Lead não encontrado ou sem permissão para alterá-lo.";
const UUID = /^[0-9a-f-]{36}$/i;

export type LeadFormState = ActionState & { duplicate?: { id: string; name: string } };

export async function createLeadAction(_prev: LeadFormState, formData: FormData): Promise<LeadFormState> {
  await requireStaff("crm.write");
  const values = textValues(formData);
  const parsed = newFullLeadSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const lead = parsed.data;
  const supabase = await createClient();

  // Mesmo telefone, WhatsApp ou CNPJ costuma ser a mesma loja: avisa e deixa a pessoa decidir.
  const numbers = [...new Set([lead.phone, lead.whatsapp].filter((n): n is string => Boolean(n)))];
  if ((numbers.length || lead.document) && values.confirm_duplicate !== "yes") {
    const list = numbers.join(",");
    const { data } = await supabase.from("leads").select("id, company_name")
      .or([...(numbers.length ? [`phone.in.(${list})`, `whatsapp.in.(${list})`] : []), ...(lead.document ? [`document.eq.${lead.document}`] : [])].join(",")).limit(1);
    if (data?.[0]) return { values, duplicate: { id: data[0].id, name: data[0].company_name } };
  }

  const { data, error } = await supabase.from("leads").insert(lead).select("id").single();
  if (error) return { error: dbErrorMessage(error), values };
  revalidatePath("/admin", "layout");
  redirect(`/admin/aquisicao/${data.id}`);
}

export async function updateLeadAction(_prev: LeadFormState, formData: FormData): Promise<LeadFormState> {
  await requireStaff("crm.write");
  const values = textValues(formData);
  const parsed = fullLeadSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const id = values.id ?? "";
  if (!UUID.test(id)) return { error: DENIED, values };

  const supabase = await createClient();
  const { data, error } = await supabase.from("leads").update(parsed.data).eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error), values };
  if (!data.length) return { error: DENIED, values };
  revalidatePath("/admin", "layout");
  redirect(`/admin/aquisicao/${id}`);
}

/** Registra um contato ou anotação. O banco atualiza o último e o próximo contato do lead. */
export async function addActivityAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("crm.write");
  const values = textValues(formData);
  const parsed = activitySchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const { lead_id, customer_id, supplier_lead_id } = values;
  if (!UUID.test(lead_id ?? supplier_lead_id ?? customer_id ?? "")) return { error: DENIED, values };

  const supabase = await createClient();
  let target: { lead_id?: string; customer_id?: string; supplier_lead_id?: string } = supplier_lead_id ? { supplier_lead_id } : { customer_id };
  if (lead_id) {
    // Lead que já virou cliente: o contato entra também na ficha do cliente.
    const { data: lead } = await supabase.from("leads").select("converted_customer_id").eq("id", lead_id).maybeSingle();
    target = { lead_id, ...(lead?.converted_customer_id && { customer_id: lead.converted_customer_id }) };
  }
  const { error } = await supabase.from("crm_activities").insert({ ...parsed.data, ...target });
  if (error) return { error: dbErrorMessage(error, { "23503": DENIED }), values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: parsed.data.type === "note" ? "Anotação registrada." : "Contato registrado." };
}

export async function moveStageAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("crm.write");
  const values = textValues(formData);
  const parsed = stageSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  const { opportunity_id, ...change } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("opportunities").update(change).eq("id", opportunity_id).select("id");
  if (error) return { error: dbErrorMessage(error), values };
  if (!data.length) return { error: DENIED, values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Etapa atualizada." };
}

/** Cria o cliente a partir do lead, ou liga o lead ao cliente que já tem o mesmo documento. */
export async function convertLeadAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("crm.write");
  const values = textValues(formData);
  const id = values.id ?? "";
  if (!UUID.test(id)) return { error: DENIED, values };
  const parsed = convertSchema.safeParse(values);
  const invalid = documentError(values);
  if (!parsed.success || invalid) {
    return { fields: { ...(!parsed.success && fieldErrors(parsed.error)), ...(invalid && { document: invalid }) }, values };
  }

  const c = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("convert_lead", {
    p_lead: id, p_customer_type: c.customer_type, p_person_type: c.person_type, p_document: c.document, p_legal_name: c.legal_name,
    p_trade_name: c.trade_name, p_contact_name: c.contact_name, p_email: c.email, p_phone: c.phone, p_state_registration: c.state_registration,
  });
  if (error) return { error: dbErrorMessage(error), values };
  revalidatePath("/admin", "layout");
  redirect(`/admin/aquisicao/${id}/converter${data?.[0]?.already_existed ? "?existente=1" : ""}`);
}
