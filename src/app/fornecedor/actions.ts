"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireSupplier } from "@/lib/auth/session";
import { dropLotFile, putLotFile } from "@/lib/lot-files";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/schemas";
import { supplierOfferSchema } from "@/lib/validation/supplier-offer";

const refresh = () => revalidatePath("/fornecedor", "layout");

/** O fornecedor manda, o lote nasce em rascunho e a equipe confere. O banco descobre de quem é pelo login. */
export async function offerLotAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSupplier();
  const values = textValues(formData);
  const parsed = supplierOfferSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const { data, error } = await (await createClient()).rpc("supplier_offer_lot", { p_data: parsed.data });
  if (error) return { error: dbErrorMessage(error).replace("Não foi possível salvar", "Não foi possível enviar"), values };
  refresh();
  redirect(`/fornecedor/lotes/${data}?novo=1`);
}

export async function addPhotoAction(formData: FormData): Promise<ActionState> {
  await requireSupplier();
  const lot = z.string().uuid().safeParse(formData.get("lot_id"));
  if (!lot.success || formData.get("kind") !== "photo") return { error: "Não foi possível guardar a foto." };
  const supabase = await createClient();
  const { data: open } = await supabase.rpc("supplier_can_edit_photos", { p_lot: lot.data });
  if (!open) return { error: "Este lote já foi aprovado. Mande a foto para a equipe da LIBARA." };
  const result = await putLotFile(supabase, lot.data, "photo", formData.get("file"));
  if (result.ok) refresh();
  return result;
}

export async function removePhotoAction(id: string): Promise<ActionState> {
  await requireSupplier();
  const result = await dropLotFile(await createClient(), id);
  if (result.ok) refresh();
  return result;
}
