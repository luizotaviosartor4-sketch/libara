"use server";

import { revalidatePath } from "next/cache";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { parseMoney } from "@/lib/crm/leads";
import { monthName } from "@/lib/intel";
import { createClient } from "@/lib/supabase/server";

/** "goals": pessoa (vazio = empresa) e valor digitado (vazio = sem meta). */
export async function saveGoalsAction(month: string, goals: Record<string, string>): Promise<ActionState> {
  await requireStaff("crm.manage_goals");
  if (!/^\d{4}-\d{2}-01$/.test(month)) return { error: "Mês inválido." };
  const fields: Record<string, string> = {};
  const list = Object.entries(goals).slice(0, 200).map(([user, text]) => {
    const amount = parseMoney(String(text));
    if (amount !== null && (Number.isNaN(amount) || amount <= 0 || amount > 999_999_999)) fields[user] = "Valor inválido. Ex.: 25.000";
    return { user: user === "empresa" ? null : user, amount };
  });
  if (Object.keys(fields).length) return { fields };
  const { error } = await (await createClient()).rpc("save_goals", { p_month: month, p_goals: list });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: `Metas de ${monthName(month)} salvas.` };
}
