import "server-only";
import { flattenCategories, type CategoryRow } from "@/lib/categories";
import type { createClient } from "@/lib/supabase/server";
import type { Option } from "../aquisicao/options";

/** Categorias em ordem de árvore; as subcategorias vêm recuadas. Inativa só aparece se já estiver em uso. */
export async function categoryTree(supabase: Awaited<ReturnType<typeof createClient>>, keep?: string | null): Promise<CategoryRow[]> {
  const { data, error } = await supabase.from("categories").select("id, name, parent_id, segment_id, active");
  if (error) throw new Error(error.message);
  return flattenCategories(data).filter((c) => c.active || c.id === keep);
}
export const categoryOptions = (rows: CategoryRow[]): Option[] => rows.map((c) => ({ id: c.id, name: `${"\u00a0\u00a0\u00a0".repeat(c.depth)}${c.name}` }));

/** A categoria e tudo o que está dentro dela. */
export function withDescendants(rows: CategoryRow[], id: string): string[] {
  const start = rows.findIndex((r) => r.id === id);
  if (start < 0) return [id];
  let end = start + 1;
  while (end < rows.length && rows[end]!.depth > rows[start]!.depth) end++;
  return rows.slice(start, end).map((r) => r.id);
}

export async function brandNames(supabase: Awaited<ReturnType<typeof createClient>>): Promise<string[]> {
  const { data, error } = await supabase.from("brands").select("name").eq("active", true).order("name").limit(1000);
  if (error) throw new Error(error.message);
  return data.map((b) => b.name);
}

export async function supplierOptions(supabase: Awaited<ReturnType<typeof createClient>>): Promise<Option[]> {
  const { data, error } = await supabase.from("v_suppliers").select("id, name").eq("active", true).order("name").limit(1000);
  if (error) throw new Error(error.message);
  return data.map((s) => ({ id: s.id!, name: s.name! }));
}
