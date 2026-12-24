"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import { requireCustomer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { addressSchema } from "@/lib/validation/orders";
import { fieldErrors } from "@/lib/validation/schemas";

export type AddressState = ActionState & { id?: string };
const MAX_ADDRESSES = 20;

/** A empresa é sempre a da sessão; as políticas do banco recusam a de outra pessoa. */
export async function addAddressAction(input: Record<string, string>): Promise<AddressState> {
  const session = await requireCustomer();
  const parsed = addressSchema.safeParse(input);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { count, error: countError } = await supabase.from("customer_addresses").select("id", { count: "exact", head: true });
  if (countError) return { error: dbErrorMessage(countError) };
  if ((count ?? 0) >= MAX_ADDRESSES) return { error: `Você já tem ${MAX_ADDRESSES} endereços. Apague um para colocar outro.` };
  const { data, error } = await supabase.from("customer_addresses")
    .insert({ ...parsed.data, customer_id: session.customer!.id, label: count ? "Outro endereço" : "Principal", is_default_shipping: !count }).select("id").single();
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/conta", "layout");
  return { ok: true, id: data.id };
}

export async function removeAddressAction(id: string): Promise<ActionState> {
  await requireCustomer();
  if (!z.string().uuid().safeParse(id).success) return { error: "Endereço não encontrado." };
  const { data, error } = await (await createClient()).from("customer_addresses").delete().eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: "Endereço não encontrado." };
  revalidatePath("/conta", "layout");
  return { ok: true, message: "Endereço apagado." };
}
