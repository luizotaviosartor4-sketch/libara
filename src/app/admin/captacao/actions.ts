"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { newSupplierLeadSchema, supplierConvertSchema, supplierLeadSchema, supplierStageSchema } from "@/lib/validation/acquisition";
import { fieldErrors } from "@/lib/validation/schemas";

const DENIED = "Cadastro não encontrado ou sem permissão para alterá-lo.";
const UUID = /^[0-9a-f-]{36}$/i;
export type SupplierLeadState = ActionState & { duplicate?: { id: string; name: string } };

export async function saveSupplierLeadAction(_prev: SupplierLeadState, formData: FormData): Promise<SupplierLeadState> {
  await requireStaff("crm.write");
  const values = textValues(formData), id = values.id ?? "";
  const supabase = await createClient();
  let saved = id;
  if (id) {
    const parsed = supplierLeadSchema.safeParse(values);
    if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
    if (!UUID.test(id)) return { error: DENIED, values };
    const { data, error } = await supabase.from("supplier_leads").update(parsed.data).eq("id", id).select("id");
    if (error) return { error: dbErrorMessage(error), values };
    if (!data.length) return { error: DENIED, values };
  } else {
    const parsed = newSupplierLeadSchema.safeParse(values);
    if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
    const l = parsed.data, numbers = [...new Set([l.phone, l.whatsapp].filter((n): n is string => Boolean(n)))];
    if ((numbers.length || l.document) && values.confirm_duplicate !== "yes") {
      const list = numbers.join(",");
      const { data } = await supabase.from("supplier_leads").select("id, company_name")
        .or([...(numbers.length ? [`phone.in.(${list})`, `whatsapp.in.(${list})`] : []), ...(l.document ? [`document.eq.${l.document}`] : [])].join(",")).limit(1);
      if (data?.[0]) return { values, duplicate: { id: data[0].id, name: data[0].company_name } };
    }
    const { data, error } = await supabase.from("supplier_leads").insert(l).select("id").single();
    if (error) return { error: dbErrorMessage(error), values };
    saved = data.id;
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/captacao/${saved}`);
}

export async function moveSupplierLeadAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("crm.write");
  const values = textValues(formData), parsed = supplierStageSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const { id, stage, lost_reason } = parsed.data;
  const { data, error } = await (await createClient()).from("supplier_leads").update({ stage, lost_reason: stage === "lost" ? lost_reason : null }).eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error), values };
  if (!data.length) return { error: DENIED, values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Etapa atualizada." };
}

/** Vira fornecedor (ou se liga ao que já tem o mesmo CNPJ) e, se pedido, o estoque entra como lote em rascunho. */
export async function convertSupplierLeadAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("suppliers.write");
  const values = textValues(formData), parsed = supplierConvertSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const c = parsed.data;
  const { data, error } = await (await createClient()).rpc("convert_supplier_lead", { p_id: c.id, p_document: c.document, p_legal_name: c.legal_name, p_lot: c.lot });
  if (error) return { error: dbErrorMessage(error), values };
  revalidatePath("/admin", "layout");
  const r = data as { supplier_id: string; lot_id: string | null };
  redirect(r.lot_id ? `/admin/lotes/${r.lot_id}` : `/admin/fornecedores/${r.supplier_id}`);
}
