"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import type { OrderStatus } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";
import { money } from "@/lib/validation/leads";
import { addressSchema, confirmSchema, receiveSchema, type ConfirmInput } from "@/lib/validation/orders";

const uuid = z.string().uuid();
type Db = Awaited<ReturnType<typeof createClient>>;
const issues = (error: z.ZodError) => Object.fromEntries(error.issues.map((i) => [i.path.join("."), i.message]).reverse());

/** Executa uma função do banco sobre o pedido. Quem pode e em que etapa, quem decide é ela. */
async function run(id: string, call: (db: Db) => PromiseLike<{ error: { code?: string; message: string } | null }>, message: string): Promise<ActionState> {
  await requireStaff("orders.read");
  if (!uuid.safeParse(id).success) return { error: "Pedido não encontrado." };
  const { error } = await call(await createClient());
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message };
}

export async function confirmOrderAction(id: string, input: ConfirmInput): Promise<ActionState> {
  const parsed = confirmSchema.safeParse(input);
  if (!parsed.success) return { fields: issues(parsed.error) };
  return run(id, (db) => db.rpc("confirm_order", { p_id: id, p_method: parsed.data.method, p_installments: parsed.data.installments }), "Venda confirmada!");
}
export async function advanceOrderAction(id: string, from: OrderStatus, to: OrderStatus, message: string, carrier = "", tracking = ""): Promise<ActionState> {
  return run(id, (db) => db.rpc("advance_order", { p_id: id, p_from: from, p_to: to, p_carrier: String(carrier).slice(0, 80), p_tracking: String(tracking).slice(0, 80) }), String(message).slice(0, 80));
}
export async function cancelOrderAction(id: string, reason: string): Promise<ActionState> {
  return run(id, (db) => db.rpc("cancel_order", { p_id: id, p_reason: String(reason).slice(0, 300) }), "Pedido cancelado. O estoque reservado foi liberado.");
}
export async function openIssueAction(id: string, reason: string): Promise<ActionState> {
  return run(id, (db) => db.rpc("open_order_issue", { p_id: id, p_reason: String(reason).slice(0, 500) }), "Ocorrência registrada.");
}
export async function resolveIssueAction(id: string, note: string, returned: boolean): Promise<ActionState> {
  return run(id, (db) => db.rpc("resolve_order_issue", { p_id: id, p_note: String(note).slice(0, 500), p_returned: returned === true }), returned ? "Devolução registrada. A mercadoria voltou ao estoque." : "Ocorrência resolvida.");
}
export async function reserveOrderAction(id: string): Promise<ActionState> {
  let missing: number | null = 0;
  const result = await run(id, async (db) => { const r = await db.rpc("reserve_order", { p_id: id }); missing = r.data; return r; }, "");
  return result.ok ? { ok: true, message: missing ? `Ainda falta mercadoria de ${missing} ${missing === 1 ? "produto" : "produtos"}.` : "Tudo reservado para este pedido." } : result;
}
export async function setDeliveryAction(id: string, pickup: boolean, address: Record<string, string>): Promise<ActionState> {
  if (pickup) return run(id, (db) => db.rpc("set_order_delivery", { p_id: id, p_pickup: true }), "O cliente vai retirar.");
  const parsed = addressSchema.safeParse(address);
  if (!parsed.success) return { fields: issues(parsed.error) };
  return run(id, (db) => db.rpc("set_order_delivery", { p_id: id, p_pickup: false, p_address: parsed.data }), "Endereço salvo.");
}
export async function setShippingAction(id: string, amount: string): Promise<ActionState> {
  const parsed = money.safeParse(String(amount));
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  return run(id, (db) => db.rpc("set_order_shipping", { p_id: id, p_amount: parsed.data ?? 0 }), "Frete salvo. O total foi atualizado.");
}
export async function addNoteAction(id: string, note: string): Promise<ActionState> {
  return run(id, (db) => db.rpc("add_order_note", { p_id: id, p_note: String(note).slice(0, 1000) }), "Anotação salva.");
}
export async function receiveAction(receivable: string, amount: string, date: string): Promise<ActionState> {
  const parsed = receiveSchema.safeParse({ amount, date });
  if (!parsed.success) return { fields: issues(parsed.error) };
  return run(receivable, (db) => db.rpc("receive_payment", { p_receivable: receivable, p_amount: parsed.data.amount, p_date: parsed.data.date }), "Pagamento registrado.");
}
export async function undoPaymentAction(receivable: string): Promise<ActionState> {
  return run(receivable, (db) => db.rpc("undo_payment", { p_receivable: receivable }), "Pagamento desfeito.");
}
