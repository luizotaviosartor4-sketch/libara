"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { LOT_MOVES } from "@/lib/lots";
import { CALC_VERSION } from "@/lib/pricing/calc";
import { cleanRaw, readCalc, runScenarios } from "@/lib/pricing/form";
import { createClient } from "@/lib/supabase/server";
import { lotMoveSchema, lotSchema, lotStoreSchema, simulationSchema } from "@/lib/validation/lots";
import { fieldErrors } from "@/lib/validation/schemas";
import { MAX_FILES } from "./limits";

const uuid = z.string().uuid();
const DENIED = "Lote não encontrado ou sem permissão para alterá-lo.";
const refresh = () => revalidatePath("/admin", "layout");

export async function saveLotAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("lots.write");
  const values = textValues(formData);
  const list = (k: string) => formData.getAll(k).map(String);
  const parsed = lotSchema.safeParse({ ...values, blocked_channels: list("blocked_channels"), blocked_states: list("blocked_states") });
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  if (values.id && !uuid.safeParse(values.id).success) return { error: DENIED, values };
  const supabase = await createClient();
  // No primeiro cadastro, p_id vai nulo: a função cria o lote.
  const { data, error } = await supabase.rpc("save_lot", { p_id: (values.id || null) as string, p_data: parsed.data });
  if (error) return { error: dbErrorMessage(error, { "23503": "O fornecedor ou a categoria não existe mais. Recarregue a página." }), values };
  refresh();
  redirect(`/admin/lotes/${data}`);
}

export async function moveLotAction(formData: FormData): Promise<ActionState> {
  await requireStaff("lots.read"); // a permissão de cada mudança é conferida no banco
  const parsed = lotMoveSchema.safeParse(textValues(formData));
  if (!parsed.success) return { error: "Não foi possível mudar a situação. Recarregue a página." };
  const { id, from, to, note } = parsed.data;
  const move = LOT_MOVES[from].find((m) => m.to === to);
  if (move?.note?.required && note.length < 3) return { fields: { note: "Preencha este campo" } };
  if (to === "approved" && from === "review" && formData.get("checked") !== "on") return { fields: { checked: "Confirme a conferência para aprovar" } };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_lot_status", { p_id: id, p_from: from, p_to: to, ...(note && { p_note: note }) });
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  return { ok: true, message: move?.done ?? "Situação atualizada." };
}

/** Põe o lote na loja: cria o produto na primeira vez, depois atualiza e reativa o mesmo. As fotos seguem do aparelho. */
export async function lotToStoreAction(formData: FormData): Promise<ActionState & { product?: string }> {
  await requireStaff("lots.write");
  await requireStaff("products.write");
  const parsed = lotStoreSchema.safeParse(textValues(formData));
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { id, ...data } = parsed.data;
  const supabase = await createClient();
  const { data: product, error } = await supabase.rpc("lot_to_store", { p_lot: id, p_data: data });
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  return { ok: true, product };
}

export async function deleteLotAction(id: string): Promise<ActionState> {
  await requireStaff("lots.write");
  if (!uuid.safeParse(id).success) return { error: DENIED };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_lot", { p_id: id });
  if (error) return { error: dbErrorMessage(error) };
  if (data.length) await supabase.storage.from("lots").remove(data);
  refresh();
  redirect("/admin/lotes");
}

const TYPES = { photo: { mime: "image/jpeg", max: 1_500_000, head: [0xff, 0xd8, 0xff], ext: "jpg" }, document: { mime: "application/pdf", max: 4_194_304, head: [0x25, 0x50, 0x44, 0x46], ext: "pdf" } } as const;

export async function addLotFileAction(formData: FormData): Promise<ActionState> {
  await requireStaff("lots.write");
  const lot = uuid.safeParse(formData.get("lot_id")), kind = formData.get("kind"), file = formData.get("file");
  if (!lot.success || (kind !== "photo" && kind !== "document")) return { error: DENIED };
  const type = TYPES[kind];
  if (!(file instanceof File) || !file.size || file.size > type.max) return { error: kind === "photo" ? "Não foi possível ler esta foto. Tente outra." : "O documento precisa ser um PDF de até 4 MB." };
  // Confere o começo do arquivo: a extensão, sozinha, não prova nada.
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (!type.head.every((b, i) => head[i] === b)) return { error: kind === "photo" ? "Não foi possível ler esta foto. Tente outra." : "Este arquivo não é um PDF." };

  const supabase = await createClient();
  const { data: current, error } = await supabase.from("lots").select("id, lot_files(kind)").eq("id", lot.data).maybeSingle();
  if (error) return { error: dbErrorMessage(error) };
  if (!current) return { error: DENIED };
  if (current.lot_files.filter((f) => f.kind === kind).length >= MAX_FILES[kind]) return { error: `Cada lote aceita até ${MAX_FILES[kind]} ${kind === "photo" ? "fotos" : "documentos"}.` };
  const path = `${lot.data}/${randomUUID()}.${type.ext}`, bucket = supabase.storage.from("lots");
  const sent = await bucket.upload(path, file, { contentType: type.mime });
  const name = kind === "photo" ? "Foto" : (file.name.replace(/[\p{Cc}/\\]/gu, "").trim().slice(0, 200) || "Documento.pdf");
  const row = sent.error ? null : await supabase.from("lot_files").insert({ lot_id: lot.data, kind, name, storage_path: path });
  if (!row || row.error) {
    console.error("[lote]", sent.error?.message ?? row?.error?.message);
    await bucket.remove([path]); // não deixa arquivo solto
    return { error: "Não foi possível guardar o arquivo. Tente novamente." };
  }
  refresh();
  return { ok: true };
}

export async function removeLotFileAction(id: string): Promise<ActionState> {
  await requireStaff("lots.write");
  if (!uuid.safeParse(id).success) return { error: DENIED };
  const supabase = await createClient();
  const { data, error } = await supabase.from("lot_files").delete().eq("id", id).select("storage_path");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: "Este arquivo já foi removido." };
  await supabase.storage.from("lots").remove(data.map((f) => f.storage_path));
  refresh();
  return { ok: true, message: "Arquivo removido." };
}

export async function saveSimulationAction(title: string, lotId: string, raw: Record<string, string>): Promise<ActionState> {
  await requireStaff("lots.read");
  const parsed = simulationSchema.safeParse({ title, lot_id: lotId });
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  // O resultado guardado é sempre o calculado aqui, nunca o que veio da tela.
  const inputs = cleanRaw(raw), { input, changes, errors } = readCalc(inputs);
  if (Object.keys(errors).length) return { error: "Revise os números destacados antes de salvar." };
  const supabase = await createClient();
  const { error } = await supabase.from("lot_simulations").insert({ title: parsed.data.title, lot_id: parsed.data.lot_id, version: CALC_VERSION, inputs, results: runScenarios(input, changes) });
  if (error) return { error: dbErrorMessage(error, { "23503": "Este lote não existe mais." }) };
  refresh();
  return { ok: true, message: "Simulação salva." };
}

export async function deleteSimulationAction(id: string): Promise<ActionState> {
  await requireStaff("lots.read");
  if (!uuid.safeParse(id).success) return { error: "Simulação não encontrada." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("lot_simulations").delete().eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: "Só quem salvou a simulação pode apagar." };
  refresh();
  return { ok: true, message: "Simulação apagada." };
}
