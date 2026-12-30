"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import { requireCustomer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const uuid = z.string().uuid();
/** Quem pode comprar, o preço e o estoque são conferidos no banco (20261230000100_os_store.sql). */
export async function setCartAction(product: string, quantity: number): Promise<ActionState> {
  await requireCustomer();
  if (!uuid.safeParse(product).success || !Number.isFinite(quantity) || quantity < 0 || quantity > 999_999) return { error: "Quantidade inválida." };
  const { error } = await (await createClient()).rpc("set_cart_item", { p_product: product, p_quantity: Math.round(quantity * 1000) / 1000 });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/loja", "layout");
  return { ok: true };
}

/** Coração do produto. A regra do banco só deixa mexer nos favoritos da própria empresa. */
export async function setFavoriteAction(product: string, on: boolean): Promise<ActionState> {
  const session = await requireCustomer();
  if (!uuid.safeParse(product).success) return { error: "Produto não encontrado." };
  const table = (await createClient()).from("favorites");
  const row = { customer_id: session.customer!.id, product_id: product };
  const { error } = on ? await table.upsert(row, { onConflict: "customer_id,product_id", ignoreDuplicates: true }) : await table.delete().match(row);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/loja", "layout");
  return { ok: true };
}

const orderSchema = z.object({ total: z.number().finite(), pickup: z.boolean(), address: uuid.nullable(), notes: z.string().max(500, "Máximo de 500 caracteres"), /** regras de revenda que estavam na tela quando ele aceitou */ rules: z.array(z.string().max(8000)).max(200) });
export async function placeOrderAction(input: z.input<typeof orderSchema>): Promise<ActionState> {
  await requireCustomer();
  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) return { error: "Confira os dados do pedido e tente de novo." };
  const { total, pickup, address, notes, rules } = parsed.data;
  const { data, error } = await (await createClient()).rpc("place_order", { p_expected: total, p_pickup: pickup, p_address: address ?? undefined, p_notes: notes, p_rules: rules });
  revalidatePath("/loja", "layout");
  if (error) return { error: dbErrorMessage(error) };
  redirect(`/conta/pedidos/${data}?novo=1`);
}

export async function repeatOrderAction(id: string): Promise<ActionState> {
  await requireCustomer();
  if (!uuid.safeParse(id).success) return { error: "Pedido não encontrado." };
  const { data, error } = await (await createClient()).rpc("repeat_order", { p_id: id });
  if (error) return { error: dbErrorMessage(error) };
  const { added, skipped } = data as { added: number; skipped: number };
  if (!added) return { error: "Nenhum produto deste pedido está disponível agora." };
  revalidatePath("/loja", "layout");
  redirect(`/loja/carrinho${skipped ? `?faltou=${skipped}` : ""}`);
}

export async function cancelMyOrderAction(id: string): Promise<ActionState> {
  await requireCustomer();
  if (!uuid.safeParse(id).success) return { error: "Pedido não encontrado." };
  const { error } = await (await createClient()).rpc("cancel_my_order", { p_id: id });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/loja", "layout");
  return { ok: true, message: "Pedido cancelado." };
}
