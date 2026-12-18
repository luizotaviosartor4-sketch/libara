"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(100_000) });

/** Cotação para o cliente logado. O banco recusa quem não estiver aprovado. */
export async function quoteAction(productId: string, qty: number) {
  const parsed = schema.safeParse({ productId, qty });
  if (!parsed.success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_price", { p_product: parsed.data.productId, p_qty: parsed.data.qty });
  if (error || !data) return null;
  const q = data as { unit_price: number; line_total: number; total_discount: number; quantity: number };
  return { unit_price: Number(q.unit_price), line_total: Number(q.line_total), total_discount: Number(q.total_discount), quantity: q.quantity };
}
