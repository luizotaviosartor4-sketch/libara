"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/** Favoritar/desfavoritar. O RLS garante que o cliente só mexe nos próprios favoritos. */
export async function toggleFavoriteAction(productId: string, favorite: boolean): Promise<{ ok: boolean; error?: string }> {
  const id = z.string().uuid().safeParse(productId);
  if (!id.success) return { ok: false, error: "Produto inválido" };
  const session = await getSession();
  if (!session?.customer) return { ok: false, error: "Entre com a conta da sua empresa" };

  const supabase = await createClient();
  const { error } = favorite
    ? await supabase.from("favorites").upsert(
        { customer_id: session.customer.id, product_id: id.data },
        { onConflict: "customer_id,product_id", ignoreDuplicates: true },
      )
    : await supabase.from("favorites").delete().eq("product_id", id.data);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/conta/favoritos");
  return { ok: true };
}
