"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { can, requireStaff } from "@/lib/auth/session";
import { whatsappUrl } from "@/lib/crm/leads";
import { ANSWER_FIELDS, answerField, AUDIENCE_OF, type ContactEntity, type Script, type ScriptVars } from "@/lib/crm/scripts";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils/format";
import { supplierLeadSchema } from "@/lib/validation/acquisition";
import { formatDocument } from "@/lib/validation/documents";
import { leadSchema } from "@/lib/validation/leads";
import { fieldErrors } from "@/lib/validation/schemas";
import { scriptSchema } from "@/lib/validation/scripts";

const COLUMNS = "id, kind, audience, title, body, field, position, active, created_by";
const target = z.object({ entity: z.enum(["lead", "customer", "supplier_lead", "supplier"]), id: z.string().uuid() });
const DENIED = "Cadastro não encontrado ou sem permissão.";

export type Conversation = {
  name: string; phone: string; url: string; vars: ScriptVars; scripts: Script[];
  /** Respostas que já estão no cadastro, pelo nome do campo. */
  answers: Record<string, string>;
  /** Pode guardar respostas e registrar o contato; "schedule": também marcar o próximo. */
  canSave: boolean; schedule: boolean; canCreate: boolean;
  first: boolean;
};

/** Tudo o que o painel precisa, carregado só quando a pessoa toca no WhatsApp. */
export async function openConversationAction(entity: ContactEntity, id: string): Promise<{ error: string } | { data: Conversation }> {
  const session = await requireStaff();
  if (!target.safeParse({ entity, id }).success) return { error: DENIED };
  const db = await createClient(), audience = AUDIENCE_OF[entity], writes = can(session, "crm.write");
  const [contact, scripts] = await Promise.all([
    entity === "lead" ? db.from("leads").select("company_name, contact_name, city, whatsapp, phone, blocked_at, last_contact_at, status, document, products_sold, purchase_potential").eq("id", id).maybeSingle()
      : entity === "supplier_lead" ? db.from("supplier_leads").select("company_name, contact_name, city, whatsapp, phone, blocked_at, last_contact_at, stage, document, products, quantity, asked_value, condition, idle_time").eq("id", id).maybeSingle()
      : entity === "customer" ? db.from("customers").select("legal_name, trade_name, contact_name, phone").eq("id", id).maybeSingle()
      : db.from("suppliers").select("legal_name, trade_name, contact_name, city, whatsapp, phone").eq("id", id).maybeSingle(),
    db.from("message_scripts").select(COLUMNS).eq("active", true).or(`audience.is.null,audience.eq.${audience}`).order("position").order("title").limit(300),
  ]);
  const failed = contact.error ?? scripts.error;
  if (failed) return { error: dbErrorMessage(failed) };
  const c = contact.data as Record<string, string | number | null> | null;
  if (!c) return { error: DENIED };
  if (c.blocked_at) return { error: "Esta pessoa pediu para não ser contatada." };
  const text = (k: string) => (c[k] === null || c[k] === undefined ? "" : String(c[k])), phone = text("whatsapp") || text("phone"), url = whatsappUrl(phone);
  if (!url) return { error: "Este cadastro não tem um WhatsApp válido. Edite o telefone, com DDD." };
  const name = text("company_name") || text("trade_name") || text("legal_name");
  const fields = audience === "customer" || entity === "supplier" ? {} : ANSWER_FIELDS[audience];
  const answers = Object.fromEntries(Object.entries(fields).map(([k, f]) => {
    const v = c[k];
    return [k, v === null || v === undefined ? "" : k === "document" ? formatDocument(String(v)) : f.input === "money" ? Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : f.input === "number" ? Number(v).toLocaleString("pt-BR", { useGrouping: false }) : String(v)];
  }));
  return { data: {
    name, phone: formatPhone(phone), url, vars: { nome: text("contact_name"), empresa: name, cidade: text("city"), eu: session.profile.full_name }, scripts: scripts.data as Script[], answers,
    canSave: writes && entity !== "supplier", schedule: (entity === "lead" && c.status === "open") || (entity === "supplier_lead" && c.stage !== "won" && c.stage !== "lost"), canCreate: writes, first: "last_contact_at" in c && !c.last_contact_at,
  } };
}

/** Guarda as respostas: as ligadas a um campo vão para o cadastro; as outras, para o histórico, com a pergunta junto. */
export async function saveAnswersAction(entity: ContactEntity, id: string, answers: Record<string, string>): Promise<ActionState> {
  await requireStaff("crm.write");
  const parsed = z.record(z.string().uuid(), z.string().max(1000, "Resposta longa demais")).safeParse(answers);
  if (!target.safeParse({ entity, id }).success || entity === "supplier" || !parsed.success) return { error: DENIED };
  const ids = Object.keys(parsed.data);
  if (!ids.length) return { error: "Nenhuma resposta nova para guardar." };
  const db = await createClient(), audience = AUDIENCE_OF[entity];
  const { data: questions, error } = await db.from("message_scripts").select("id, title, body, field").in("id", ids).eq("kind", "question").eq("audience", audience);
  if (error) return { error: dbErrorMessage(error) };

  type LeadChange = Partial<z.output<typeof leadSchema>>; type SupplierChange = Partial<z.output<typeof supplierLeadSchema>>;
  const shape = (entity === "lead" ? leadSchema.shape : supplierLeadSchema.shape) as Record<string, z.ZodType>, change: Record<string, unknown> = {}, fields: Record<string, string> = {}, notes: string[] = [];
  for (const q of questions) {
    const answer = parsed.data[q.id]!.trim();
    if (!answerField(audience, q.field)) { if (answer) notes.push(`${q.body}\n${answer}`); continue; }
    const value = shape[q.field!]!.safeParse(answer);
    if (value.success) change[q.field!] = value.data; else fields[q.id] = value.error.issues[0]?.message ?? "Resposta inválida";
  }
  if (Object.keys(fields).length) return { fields };
  if (Object.keys(change).length) {
    const saved = entity === "lead" ? await db.from("leads").update(change as LeadChange).eq("id", id).select("id") : await db.from("supplier_leads").update(change as SupplierChange).eq("id", id).select("id");
    if (saved.error) return { error: dbErrorMessage(saved.error) };
    if (!saved.data.length) return { error: DENIED };
  }
  if (notes.length) {
    const link = entity === "lead" ? { lead_id: id } : entity === "customer" ? { customer_id: id } : { supplier_lead_id: id };
    const noted = await db.from("crm_activities").insert({ ...link, type: "note", description: `Qualificação\n\n${notes.join("\n\n")}`.slice(0, 2000) });
    if (noted.error) return { error: dbErrorMessage(noted.error, { "23503": DENIED }) };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: notes.length && !Object.keys(change).length ? "Respostas guardadas no histórico." : notes.length ? "Respostas guardadas no cadastro e no histórico." : "Respostas guardadas no cadastro." };
}

export async function saveScriptAction(formData: FormData): Promise<ActionState> {
  await requireStaff("crm.write");
  const parsed = scriptSchema.safeParse(textValues(formData));
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { id, kind, ...rest } = parsed.data, db = await createClient();
  const taken = { "23505": rest.field ? "Já existe uma pergunta com este título ou para este campo." : "Já existe um script com este título." };
  if (id) {
    const { data, error } = await db.from("message_scripts").update(rest).eq("id", id).select("id");
    if (error) return { error: dbErrorMessage(error, taken) };
    if (!data.length) return { error: "Só quem criou ou a liderança comercial pode alterar este script." };
  } else {
    const { error } = await db.from("message_scripts").insert({ ...rest, kind });
    if (error) return { error: dbErrorMessage(error, taken) };
  }
  revalidatePath("/admin/whatsapp");
  return { ok: true, message: id ? "Script salvo." : kind === "library" ? "Mensagem guardada na biblioteca." : "Script criado." };
}

export async function setScriptActiveAction(id: string, active: boolean): Promise<ActionState> {
  await requireStaff("crm.write");
  if (!z.string().uuid().safeParse(id).success) return { error: "Script não encontrado." };
  const { data, error } = await (await createClient()).from("message_scripts").update({ active }).eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error, { "23505": "Já existe um script ativo igual a este." }) };
  if (!data.length) return { error: "Só quem criou ou a liderança comercial pode alterar este script." };
  revalidatePath("/admin/whatsapp");
  return { ok: true, message: active ? "Script de volta na lista." : "Script arquivado." };
}
