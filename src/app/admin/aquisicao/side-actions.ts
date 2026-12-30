"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const target = z.object({ entity: z.enum(["lead", "supplier_lead"]), id: z.string().uuid() });
export type SwitchResult = ActionState & { href?: string };

/** Passa o cadastro de Lojistas para Fornecedores, ou o contrário, com o histórico. */
export async function switchSideAction(entity: "lead" | "supplier_lead", id: string): Promise<SwitchResult> {
  await requireStaff("crm.write");
  if (!target.safeParse({ entity, id }).success) return { error: "Cadastro não encontrado." };
  const { data, error } = await (await createClient()).rpc("switch_side", { p_entity: entity, p_id: id });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  const r = data as { id: string; merged: boolean }, to = entity === "lead" ? "Fornecedores" : "Lojistas";
  return { ok: true, message: r.merged ? `Juntado com o cadastro que já estava em ${to}.` : `Agora está em ${to}.`, href: `/admin/${entity === "lead" ? "captacao" : "aquisicao"}/${r.id}` };
}

/** A equipe olhou e o lado está certo: sai do aviso. */
export async function confirmSideAction(entity: "lead" | "supplier_lead", id: string): Promise<ActionState> {
  await requireStaff("crm.write");
  if (!target.safeParse({ entity, id }).success) return { error: "Cadastro não encontrado." };
  const db = await createClient(), change = { side_checked_at: new Date().toISOString() };
  const { data, error } = entity === "lead" ? await db.from("leads").update(change).eq("id", id).select("id") : await db.from("supplier_leads").update(change).eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: "Cadastro não encontrado." };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Certo, fica onde está." };
}
