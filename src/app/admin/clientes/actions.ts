"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  customer_id: z.string().uuid(),
  status: z.enum(["approved", "rejected", "blocked"]),
  reason: z.string().trim().max(500).optional(),
});

export type StatusActionState = { error?: string; ok?: boolean };

export async function setCustomerStatusAction(_prev: StatusActionState, formData: FormData): Promise<StatusActionState> {
  await requireStaff("customers.approve");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Dados inválidos." };
  if (parsed.data.status !== "approved" && !parsed.data.reason) return { error: "Informe o motivo." };

  const supabase = await createClient();
  // A função no banco checa a permissão de novo, audita e notifica o cliente.
  const { error } = await supabase.rpc("set_customer_status", {
    p_customer: parsed.data.customer_id,
    p_status: parsed.data.status,
    p_reason: parsed.data.reason ?? null,
  });
  if (error) return { error: error.message };

  revalidatePath("/admin/clientes");
  revalidatePath("/admin");
  return { ok: true };
}
