"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { searchTerm } from "@/lib/crm/leads";
import { createClient } from "@/lib/supabase/server";
import { proposalSchema, type ProposalInput } from "@/lib/validation/proposals";
import { seesCost } from "../produtos/access";

const uuid = z.string().uuid();
const TARGET = /^([oc]):([0-9a-f-]{36})$/i;
const NOT_FOUND = "Proposta não encontrada.";

export type PickedProduct = { id: string; name: string; sku: string; unit: string; cover: string | null; available: number; price: number; min: number; cost: number | null };

/** Produtos ativos para colocar na proposta. Custo só para quem pode ver custo. */
export async function searchProductsAction(q: string): Promise<PickedProduct[]> {
  const session = await requireStaff("sales.write");
  const supabase = await createClient();
  let list = supabase.from("v_products").select("id, name, sku, unit, cover, available_quantity, base_price, min_order_qty, cost").eq("active", true);
  for (const word of searchTerm(String(q).slice(0, 80)).split("%").filter(Boolean).slice(0, 8)) list = list.like("search", `%${word}%`);
  const { data, error } = await list.order("name").limit(30);
  if (error) throw new Error(error.message);
  const cost = seesCost(session);
  return data.map((p) => ({ id: p.id!, name: p.name!, sku: String(p.sku), unit: p.unit!, cover: p.cover, available: p.available_quantity!, price: p.base_price!, min: p.min_order_qty ?? 1, cost: cost ? p.cost : null }));
}

const quoteSchema = z.array(z.object({ product_id: uuid, quantity: z.number().positive().max(99_999_999) })).max(200);
/** Preço de cada produto para este cliente nesta quantidade. */
export async function quoteAction(target: string, items: { product_id: string; quantity: number }[]): Promise<Record<string, number>> {
  await requireStaff("sales.write");
  const parsed = quoteSchema.safeParse(items);
  if (!parsed.success) return {};
  const [, kind, id] = TARGET.exec(String(target)) ?? [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quote_items", { p_opportunity: (kind === "o" ? id : null) as string, p_customer: (kind === "c" ? id : null) as string, p_items: parsed.data });
  if (error) throw new Error(error.message);
  return Object.fromEntries(data.map((r) => [r.product_id, r.price]));
}

/** Gera o pedido de uma proposta. Rascunho é enviado antes; com desconto acima do limite, vira pedido de aprovação. */
async function makeOrder(db: Awaited<ReturnType<typeof createClient>>, id: string): Promise<{ order: string } | { pending: true } | { error: string }> {
  const { data, error } = await db.from("v_proposals").select("status").eq("id", id).maybeSingle();
  if (error || !data) return { error: error ? dbErrorMessage(error) : NOT_FOUND };
  if (data.status === "draft") {
    const sent = await db.rpc("send_proposal", { p_id: id });
    if (sent.error) return { error: dbErrorMessage(sent.error) };
    if (sent.data === "pending") return { pending: true };
  }
  const order = await db.rpc("create_order", { p_proposal: id });
  return order.error ? { error: dbErrorMessage(order.error) } : { order: order.data };
}
export async function createOrderAction(id: string): Promise<ActionState> {
  await requireStaff("sales.write");
  if (!uuid.safeParse(id).success) return { error: NOT_FOUND };
  const made = await makeOrder(await createClient(), id);
  revalidatePath("/admin", "layout");
  if ("error" in made) return made;
  if ("pending" in made) return { ok: true, message: "O desconto passa do limite. Pedido de aprovação enviado." };
  redirect(`/admin/pedidos/${made.order}`);
}

/** "order": Novo pedido. Salva a proposta e já gera o pedido dela. */
export async function saveProposalAction(_prev: ActionState, input: ProposalInput & { id?: string; order?: boolean }): Promise<ActionState> {
  await requireStaff("sales.write");
  const parsed = proposalSchema.safeParse(input);
  if (!parsed.success) return { fields: Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message]).reverse()) };
  if (input.id !== undefined && !uuid.safeParse(input.id).success) return { error: NOT_FOUND };
  const { target, ...data } = parsed.data;
  const [, kind, id] = TARGET.exec(target)!;
  const supabase = await createClient();
  const saved = await supabase.rpc("save_proposal", { p_id: (input.id ?? null) as string, p_data: { ...data, opportunity_id: kind === "o" ? id! : null, customer_id: kind === "c" ? id! : null } });
  if (saved.error) return { error: dbErrorMessage(saved.error) };
  const made = input.order === true ? await makeOrder(supabase, saved.data) : null;
  revalidatePath("/admin", "layout");
  // Não virou pedido (falta aprovar, por exemplo): a proposta está salva e a tela dela explica o que falta.
  redirect(made && "order" in made ? `/admin/pedidos/${made.order}` : `/admin/negociacoes/${saved.data}`);
}

/** Executa uma função do banco sobre a proposta. As regras (quem pode, em que situação) são dela. */
async function run(id: string, call: (supabase: Awaited<ReturnType<typeof createClient>>) => PromiseLike<{ error: { code?: string; message: string } | null }>, message: string): Promise<ActionState> {
  if (!uuid.safeParse(id).success) return { error: NOT_FOUND };
  const { error } = await call(await createClient());
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message };
}

export async function sendProposalAction(id: string): Promise<ActionState> {
  await requireStaff("sales.write");
  let pending = false;
  const result = await run(id, async (db) => { const r = await db.rpc("send_proposal", { p_id: id }); pending = r.data === "pending"; return r; }, "");
  return result.ok ? { ok: true, message: pending ? "Pedido de aprovação enviado." : "Proposta marcada como enviada." } : result;
}
export async function reviewProposalAction(id: string, approve: boolean, note: string): Promise<ActionState> {
  await requireStaff("pricing.write");
  return run(id, (db) => db.rpc("review_proposal", { p_id: id, p_approve: approve === true, p_note: String(note).slice(0, 500) }), approve ? "Desconto aprovado." : "Desconto recusado. Quem montou a proposta foi avisado.");
}
export async function closeProposalAction(id: string, accepted: boolean, reason: string): Promise<ActionState> {
  await requireStaff("sales.write");
  return run(id, (db) => db.rpc("close_proposal", { p_id: id, p_accepted: accepted === true, p_reason: String(reason).slice(0, 300) }), accepted ? "Proposta aceita." : "Recusa registrada.");
}
export async function reopenProposalAction(id: string): Promise<ActionState> {
  await requireStaff("sales.write");
  return run(id, (db) => db.rpc("reopen_proposal", { p_id: id }), "A proposta voltou a aguardar resposta.");
}
export async function reviseProposalAction(id: string): Promise<ActionState> {
  await requireStaff("sales.write");
  let next: string | null = null;
  const result = await run(id, async (db) => { const r = await db.rpc("revise_proposal", { p_id: id }); next = r.data; return r; }, "");
  if (!result.ok) return result;
  redirect(`/admin/negociacoes/${next}/editar`);
}
export async function deleteProposalAction(id: string): Promise<ActionState> {
  await requireStaff("sales.write");
  const result = await run(id, (db) => db.rpc("delete_proposal", { p_id: id }), "");
  if (!result.ok) return result;
  redirect("/admin/negociacoes");
}
