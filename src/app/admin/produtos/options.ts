import "server-only";
import { createClient } from "@/lib/supabase/server";
import { buildTree, type TreeNode } from "@/lib/catalog";

type Cat = { id: string; name: string; parent_id: string | null; active: boolean; sort_order: number };

/** Categorias em ordem de árvore, com a profundidade para indentar no <select>. */
export async function categoryOptions(): Promise<{ id: string; name: string; depth: number; active: boolean }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, name, parent_id, active, sort_order").order("sort_order").order("name");
  const out: { id: string; name: string; depth: number; active: boolean }[] = [];
  const walk = (nodes: TreeNode<Cat>[], depth: number) => {
    for (const n of nodes) {
      out.push({ id: n.id, name: n.name, depth, active: n.active });
      walk(n.children, depth + 1);
    }
  };
  walk(buildTree((data ?? []) as Cat[]), 0);
  return out;
}

export async function brandOptions(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("brands").select("id, name").order("name");
  return (data ?? []) as { id: string; name: string }[];
}
