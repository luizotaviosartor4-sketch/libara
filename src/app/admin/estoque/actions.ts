"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatQty } from "@/lib/products";
import { fieldErrors } from "@/lib/validation/schemas";
import { reservationSchema, stockSchema } from "@/lib/validation/stock";

const uuid = z.string().uuid();
const DENIED = "Produto não encontrado ou sem permissão para alterá-lo.";
const DONE = { purchase: "Compra registrada.", return: "Devolução registrada.", other_in: "Entrada registrada.", out: "Saída registrada.", count: "Contagem registrada." };

export async function registerStockAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("inventory.write");
  const values = textValues(formData);
  const parsed = stockSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  if (!uuid.safeParse(values.product_id).success) return { error: DENIED, values };
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_stock", {
    p_product: values.product_id!, p_kind: d.kind, p_quantity: d.quantity, p_request: d.request,
    ...(d.note && { p_note: d.note }),
    ...(d.kind === "purchase" && { p_unit_cost: d.unit_cost!, ...(d.supplier_id && { p_supplier: d.supplier_id }) }),
    ...(d.kind === "out" && { p_reason: d.reason }),
  });
  if (error) return { error: dbErrorMessage(error, { "23503": "O fornecedor não existe mais. Recarregue a página." }), values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: `${DONE[d.kind]} Saldo: ${formatQty(data, values.unit ?? "un")}.` };
}

export async function undoStockAction(id: number): Promise<ActionState> {
  await requireStaff("inventory.write");
  if (!Number.isSafeInteger(id)) return { error: "Lançamento não encontrado" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("undo_stock_movement", { p_id: id });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Lançamento desfeito. O saldo voltou ao que era." };
}

export async function reserveStockAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireStaff("inventory.read");
  const values = textValues(formData);
  if (!can(session, "inventory.write") && !can(session, "orders.write")) return { error: "Você não tem permissão para reservar estoque.", values };
  const parsed = reservationSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  if (!uuid.safeParse(values.product_id).success) return { error: DENIED, values };
  const { quantity, customer_id, note, until } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("reserve_stock", {
    p_product: values.product_id!, p_quantity: quantity, ...(customer_id && { p_customer: customer_id }), ...(note && { p_note: note }), ...(until && { p_until: until }),
  });
  if (error) return { error: dbErrorMessage(error, { "23503": "O cliente não existe mais. Recarregue a página." }), values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Reserva feita." };
}

export async function releaseReservationAction(id: string): Promise<ActionState> {
  await requireStaff("inventory.read");
  if (!uuid.safeParse(id).success) return { error: "Reserva não encontrada" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("release_reservation", { p_id: id });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Reserva liberada." };
}
