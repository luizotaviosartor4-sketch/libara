"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function setContactBlockAction(entity: "lead" | "supplier_lead", id: string, on: boolean, reason: string): Promise<ActionState> {
  await requireStaff("crm.write");
  const parsed = z.object({ entity: z.enum(["lead", "supplier_lead"]), id: z.string().uuid(), on: z.boolean(), reason: z.string().trim().max(300) }).safeParse({ entity, id, on, reason });
  if (!parsed.success) return { error: "Cadastro não encontrado." };
  const { data, error } = await (await createClient()).rpc("set_contact_block", { p_entity: entity, p_id: id, p_on: on, p_reason: parsed.data.reason });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  const more = data > 1 ? ` Vale para ${data} cadastros com o mesmo contato.` : "";
  return { ok: true, message: on ? `Marcado para não ser contatado.${more}` : `Contato liberado.${more}` };
}
