"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/** Marca como lida uma notificação (com "id") ou todas. O RLS limita às da própria pessoa. */
export async function markReadAction(formData: FormData): Promise<void> {
  await requireStaff();
  const id = formData.get("id");
  const supabase = await createClient();
  let query = supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (typeof id === "string" && id) query = query.eq("id", id);
  const { error } = await query;
  if (error) throw new Error("Não foi possível atualizar as notificações.");
  revalidatePath("/admin", "layout");
}
