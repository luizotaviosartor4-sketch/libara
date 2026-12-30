import "server-only";
import { randomUUID } from "node:crypto";
import { MAX_FILES } from "@/app/admin/lotes/limits";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import type { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;
const TYPES = { photo: { mime: "image/jpeg", max: 1_500_000, head: [0xff, 0xd8, 0xff], ext: "jpg" }, document: { mime: "application/pdf", max: 4_194_304, head: [0x25, 0x50, 0x44, 0x46], ext: "pdf" } } as const;

/** Guarda foto ou documento do lote com a sessão de quem envia: quem decide se pode é o banco. */
export async function putLotFile(supabase: Db, lot: string, kind: keyof typeof TYPES, file: FormDataEntryValue | null): Promise<ActionState> {
  const type = TYPES[kind];
  if (!(file instanceof File) || !file.size || file.size > type.max) return { error: kind === "photo" ? "Não foi possível ler esta foto. Tente outra." : "O documento precisa ser um PDF de até 4 MB." };
  // Confere o começo do arquivo: a extensão, sozinha, não prova nada.
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (!type.head.every((b, i) => head[i] === b)) return { error: kind === "photo" ? "Não foi possível ler esta foto. Tente outra." : "Este arquivo não é um PDF." };

  const { count, error } = await supabase.from("lot_files").select("id", { count: "exact", head: true }).eq("lot_id", lot).eq("kind", kind);
  if (error) return { error: dbErrorMessage(error) };
  if ((count ?? 0) >= MAX_FILES[kind]) return { error: `Cada lote aceita até ${MAX_FILES[kind]} ${kind === "photo" ? "fotos" : "documentos"}.` };
  const path = `${lot}/${randomUUID()}.${type.ext}`, bucket = supabase.storage.from("lots");
  const sent = await bucket.upload(path, file, { contentType: type.mime });
  const name = kind === "photo" ? "Foto" : (file.name.replace(/[\p{Cc}/\\]/gu, "").trim().slice(0, 200) || "Documento.pdf");
  const row = sent.error ? null : await supabase.from("lot_files").insert({ lot_id: lot, kind, name, storage_path: path });
  if (!row || row.error) {
    console.error("[lote]", sent.error?.message ?? row?.error?.message);
    await bucket.remove([path]); // não deixa arquivo solto
    return { error: "Não foi possível guardar o arquivo. Tente novamente." };
  }
  return { ok: true };
}

export async function dropLotFile(supabase: Db, id: string): Promise<ActionState> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Este arquivo já foi removido." };
  const { data, error } = await supabase.from("lot_files").delete().eq("id", id).select("storage_path");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: "Este arquivo já foi removido." };
  await supabase.storage.from("lots").remove(data.map((f) => f.storage_path));
  return { ok: true, message: "Arquivo removido." };
}
