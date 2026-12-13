"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ENTITIES, isEntityKey } from "@/lib/crm/entities";
import { dbErrorMessage, parseEntityForm, rawForm, type FormState } from "@/lib/crm/server";

const uuid = z.string().uuid();

function refresh() {
  revalidatePath("/admin/crm", "layout");
}

/* ---------------------------------------------------------------------------
   Cadastros genéricos (criar / editar / excluir)
   --------------------------------------------------------------------------- */

export async function saveEntityAction(entity: string, id: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
  if (!isEntityKey(entity)) return { error: "Cadastro desconhecido." };
  const def = ENTITIES[entity];
  await requireStaff(def.writePermission);
  if (id !== null && !uuid.safeParse(id).success) return { error: "Registro inválido." };

  const { values, errors } = parseEntityForm(def, fd, id === null);
  const attempt = (_prev.attempt ?? 0) + 1;
  if (Object.keys(errors).length) return { error: "Confira os campos destacados.", fieldErrors: errors, raw: rawForm(fd), attempt };

  const supabase = await createClient();
  const query = id === null
    ? supabase.from(def.table).insert(values).select("*").single()
    : supabase.from(def.table).update(values).eq("id", id).select("*").single();
  const { data, error } = await query;
  if (error) return { error: dbErrorMessage(error), raw: rawForm(fd), attempt };
  if (!data) return { error: "Registro não encontrado ou sem permissão.", raw: rawForm(fd), attempt };

  refresh();
  redirect(def.backTo(data as Record<string, unknown>));
}

export async function deleteEntityAction(fd: FormData): Promise<void> {
  const entity = String(fd.get("entity") ?? "");
  const id = String(fd.get("id") ?? "");
  const back = String(fd.get("back") ?? "/admin/crm");
  if (!isEntityKey(entity) || !uuid.safeParse(id).success) return;
  const def = ENTITIES[entity];
  await requireStaff(def.deletePermission);
  const supabase = await createClient();
  const { error } = await supabase.from(def.table).delete().eq("id", id);
  if (error) redirect(`${back}${back.includes("?") ? "&" : "?"}erro=${encodeURIComponent(dbErrorMessage(error))}`);
  refresh();
  redirect(back.startsWith("/admin/crm") ? back : "/admin/crm");
}

/* ---------------------------------------------------------------------------
   Oportunidades (cruzamento oferta × procura)
   --------------------------------------------------------------------------- */

export async function refreshMatchesAction(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireStaff("crm.write");
  const min = Math.min(90, Math.max(20, Number(fd.get("min_score")) || 35));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("crm_refresh_matches", { p_min_score: min });
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  const r = data as { new: number; updated: number; removed: number };
  return {
    ok: true,
    message: `Cruzamento refeito: ${r.new} nova(s), ${r.updated} atualizada(s), ${r.removed} que deixaram de fazer sentido.`,
  };
}

const reviewSchema = z.object({
  id: uuid,
  status: z.enum(["validating", "discarded", "suggested"]),
  reason: z.string().trim().max(300).optional(),
});

export async function reviewMatchAction(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireStaff("crm.write");
  const parsed = reviewSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: "Dados inválidos." };
  if (parsed.data.status === "discarded" && !parsed.data.reason) return { error: "Diga por que está descartando." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("crm_review_match", {
    p_match: parsed.data.id, p_status: parsed.data.status, p_reason: parsed.data.reason || null,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  return { ok: true };
}

export async function convertMatchAction(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireStaff("crm.write");
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { error: "Dados inválidos." };
  const owner = uuid.safeParse(fd.get("owner_id"));
  const rep = uuid.safeParse(fd.get("representative_id"));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("crm_convert_match", {
    p_match: id.data, p_owner: owner.success ? owner.data : null, p_representative: rep.success ? rep.data : null,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  redirect(`/admin/crm/pipeline/${data}`);
}

/* ---------------------------------------------------------------------------
   Pipeline
   --------------------------------------------------------------------------- */

const moveSchema = z.object({
  id: uuid,
  stage: z.enum(["prospecting", "qualification", "proposal", "negotiation", "won", "lost"]),
  lost_reason: z.string().trim().max(300).optional(),
});

export async function moveDealAction(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireStaff("crm.write");
  const parsed = moveSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: "Dados inválidos." };
  if (parsed.data.stage === "lost" && !parsed.data.lost_reason) return { error: "Informe o motivo da perda." };
  const supabase = await createClient();
  const patch: Record<string, unknown> = { stage: parsed.data.stage, probability: null };
  if (parsed.data.stage === "lost") patch.lost_reason = parsed.data.lost_reason;
  const { error } = await supabase.from("crm_deals").update(patch).eq("id", parsed.data.id);
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  return { ok: true };
}

/* ---------------------------------------------------------------------------
   Comissões e tarefas
   --------------------------------------------------------------------------- */

const commissionSchema = z.object({ id: uuid, status: z.enum(["pending", "approved", "paid", "cancelled"]) });

export async function setCommissionStatusAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await requireStaff("crm.commissions");
  const parsed = commissionSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: "Dados inválidos." };
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status: parsed.data.status };
  if (parsed.data.status === "approved") Object.assign(patch, { approved_by: session.userId, approved_at: now, paid_at: null });
  if (parsed.data.status === "paid") patch.paid_at = now;
  if (parsed.data.status === "pending") Object.assign(patch, { approved_by: null, approved_at: null, paid_at: null });
  const supabase = await createClient();
  const { data, error } = await supabase.from("crm_commissions").update(patch).eq("id", parsed.data.id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data?.length) return { error: "Comissão não encontrada ou sem permissão." };
  refresh();
  return { ok: true };
}

const taskSchema = z.object({ id: uuid, status: z.enum(["todo", "doing", "done", "cancelled"]) });

export async function setTaskStatusAction(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireStaff("crm.write");
  const parsed = taskSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: "Dados inválidos." };
  const supabase = await createClient();
  const { error } = await supabase.from("crm_tasks").update({ status: parsed.data.status }).eq("id", parsed.data.id);
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  return { ok: true };
}

/* ---------------------------------------------------------------------------
   Dados de demonstração (sempre marcados com [DEMO] e is_demo)
   --------------------------------------------------------------------------- */

export async function seedDemoAction(_prev: FormState): Promise<FormState> {
  await requireStaff("crm.admin");
  const supabase = await createClient();
  const { error } = await supabase.rpc("crm_seed_demo");
  if (error) return { error: error.code === "P0001" ? error.message : dbErrorMessage(error) };
  refresh();
  return { ok: true, message: "Dados de demonstração criados. Eles aparecem com a etiqueta DEMO e ficam fora dos indicadores, a não ser que você ligue “Incluir demonstração”." };
}

export async function purgeDemoAction(_prev: FormState): Promise<FormState> {
  await requireStaff("crm.admin");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("crm_purge_demo");
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  const r = data as { companies: number; representatives: number; team_members: number };
  return { ok: true, message: `Demonstração apagada: ${r.companies} empresa(s), ${r.representatives} representante(s) e ${r.team_members} pessoa(s) de equipe, com tudo o que estava ligado a elas.` };
}
