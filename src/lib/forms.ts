import type { z } from "zod";
import { fieldErrors } from "@/lib/validation/schemas";
import type { ActionState } from "@/components/admin";

/** FormData → objeto simples (campos repetidos viram o último valor). */
export function formObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string") out[k] = v;
  return out;
}

export function invalid(error: z.ZodError): ActionState {
  return { error: "Revise os campos destacados.", errors: fieldErrors(error) };
}

/** Traduz erros comuns do Postgres/Supabase para mensagens que o usuário entende. */
export function dbError(error: { code?: string; message: string; details?: string | null }): ActionState {
  if (error.code === "23505") {
    if (/sku/i.test(error.message + (error.details ?? ""))) return { error: "Já existe um produto com este SKU.", errors: { sku: "SKU já cadastrado" } };
    if (/name/i.test(error.message + (error.details ?? ""))) return { error: "Já existe um registro com este nome.", errors: { name: "Nome já usado" } };
    return { error: "Registro duplicado." };
  }
  if (error.code === "23503") return { error: "Este registro está em uso e não pode ser removido. Desative-o em vez de excluir." };
  if (error.code === "42501") return { error: "Você não tem permissão para esta ação." };
  return { error: error.message };
}
