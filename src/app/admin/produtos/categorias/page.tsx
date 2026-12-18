import type { Metadata } from "next";
import { Badge, Card } from "@/components/ui";
import { EmptyState, PageHeader } from "@/components/admin";
import { ConfirmButton } from "@/components/admin/submit-button";
import { buildTree, type TreeNode } from "@/lib/catalog";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils/format";
import { deleteCategoryAction } from "../actions";
import { categoryOptions } from "../options";
import { CatalogTabs } from "../tabs";
import { CategoryForm, EditableCategory } from "./category-form";

export const metadata: Metadata = { title: "Categorias" };

type Cat = { id: string; name: string; slug: string; parent_id: string | null; description: string | null; sort_order: number; active: boolean };

export default async function CategoriesPage() {
  const session = await requireStaff("products.read");
  const canWrite = can(session, "products.write");
  const supabase = await createClient();
  const [{ data }, { data: counts }, options] = await Promise.all([
    supabase.from("categories").select("id, name, slug, parent_id, description, sort_order, active").order("sort_order").order("name"),
    supabase.from("products").select("category_id").eq("active", true),
    categoryOptions(),
  ]);
  const productCount = new Map<string, number>();
  for (const r of (counts ?? []) as { category_id: string | null }[]) {
    if (r.category_id) productCount.set(r.category_id, (productCount.get(r.category_id) ?? 0) + 1);
  }
  const tree = buildTree((data ?? []) as Cat[]);

  const render = (nodes: TreeNode<Cat>[], depth: number): React.ReactNode => (
    <ul className={cn("divide-y divide-neutral-100", depth > 0 && "ml-6 border-l border-neutral-200")}>
      {nodes.map((n) => {
        const info = (
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-medium text-neutral-900">
              {n.name}
              {!n.active && <Badge>Inativa</Badge>}
              <span className="text-xs font-normal text-neutral-500">{productCount.get(n.id) ?? 0} produtos ativos</span>
            </p>
            <p className="text-xs text-neutral-500">/{n.slug}{n.description ? ` · ${n.description}` : ""}</p>
          </div>
        );
        return (
          <li key={n.id} className="px-4 py-3">
            {canWrite ? (
              <div className="flex items-start gap-2">
                <div className="flex-1"><EditableCategory category={n} options={options}>{info}</EditableCategory></div>
                <form action={deleteCategoryAction}>
                  <input type="hidden" name="id" value={n.id} />
                  <ConfirmButton size="sm" variant="ghost" className="text-red-600"
                    message={`Excluir “${n.name}”? Produtos e subcategorias dela ficarão sem categoria. Para só esconder da loja, desative.`}>
                    Excluir
                  </ConfirmButton>
                </form>
              </div>
            ) : info}
            {n.children.length > 0 && <div className="mt-3">{render(n.children, depth + 1)}</div>}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Catálogo" description="Categorias organizam a loja e os filtros. Subcategorias herdam promoções da categoria principal." />
      <CatalogTabs active="categorias" />
      {canWrite && (
        <Card className="p-6">
          <h2 className="mb-4 font-semibold text-navy-950">Nova categoria</h2>
          <CategoryForm options={options} />
        </Card>
      )}
      {tree.length === 0 ? <EmptyState title="Nenhuma categoria cadastrada" /> : <Card className="overflow-hidden">{render(tree, 0)}</Card>}
    </div>
  );
}
