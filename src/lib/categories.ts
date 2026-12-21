export type CategoryNode = {
  id: string; name: string; parent_id: string | null; segment_id: string | null; active: boolean;
};
export type CategoryRow = CategoryNode & { depth: number };

/** Lista em ordem de árvore, com a profundidade de cada categoria. */
export function flattenCategories(categories: CategoryNode[]): CategoryRow[] {
  const ids = new Set(categories.map((c) => c.id));
  const byParent = new Map<string | null, CategoryNode[]>();
  for (const c of categories) {
    // Pai fora da lista (ex.: oculto por permissão): exibe na raiz em vez de sumir.
    const key = c.parent_id && ids.has(c.parent_id) ? c.parent_id : null;
    byParent.set(key, [...(byParent.get(key) ?? []), c]);
  }
  const out: CategoryRow[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const c of (byParent.get(parent) ?? []).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))) {
      out.push({ ...c, depth });
      walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** Categorias que podem ser "pai" de uma categoria: todas, menos ela e suas descendentes. */
export function parentOptions(rows: CategoryRow[], id: string): CategoryRow[] {
  const start = rows.findIndex((r) => r.id === id);
  if (start < 0) return rows;
  const depth = rows[start]!.depth;
  let end = start + 1;
  while (end < rows.length && rows[end]!.depth > depth) end++;
  return [...rows.slice(0, start), ...rows.slice(end)];
}
