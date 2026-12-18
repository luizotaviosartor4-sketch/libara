import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getSession, type Session } from "@/lib/auth/session";
import { productImageUrlClient } from "@/lib/image-url";

/* -----------------------------------------------------------------------------
   Catálogo: consultas da loja. Tudo passa pela sessão do usuário (RLS) e pelas
   funções do banco (search_catalog, my_prices), então o preço exibido é o mesmo
   que o pedido vai cobrar.
   ----------------------------------------------------------------------------- */

export type CatalogItem = {
  id: string;
  sku: string;
  name: string;
  slug: string;
  short_description: string | null;
  category_id: string | null;
  category_name: string | null;
  category_slug: string | null;
  brand_id: string | null;
  brand_name: string | null;
  brand_slug: string | null;
  unit: string;
  min_order_qty: number;
  order_multiple: number;
  is_featured: boolean;
  launched_at: string | null;
  public_price: number | null;
  public_suggested_retail_price: number | null;
  availability: "in_stock" | "low_stock" | "out_of_stock";
  cover_image: string | null;
  on_promotion: boolean;
  is_new: boolean;
  total_count?: number;
};

export type PriceQuote = {
  product_id: string;
  quantity: number;
  list_price: number;
  tier_discount: number;
  rule_discount: number;
  rule_id: string | null;
  rule_name: string | null;
  is_promotion: boolean;
  quantity_discount: number;
  total_discount: number;
  unit_price: number;
  line_total: number;
};

/** Quem está vendo a loja — define o que aparece no lugar do preço. */
export type Viewer = "visitor" | "pending" | "approved" | "blocked" | "staff";

export function viewerOf(session: Session | null): Viewer {
  if (!session) return "visitor";
  if (session.profile.kind === "staff") return "staff";
  const status = session.customer?.status;
  if (status === "approved") return "approved";
  if (status === "blocked" || status === "rejected") return "blocked";
  return "pending";
}

export const getViewer = cache(async () => {
  const session = await getSession();
  return { session, viewer: viewerOf(session) };
});

export const SORTS = {
  featured: "Destaques",
  relevance: "Mais relevantes",
  best_selling: "Mais vendidos",
  newest: "Lançamentos",
  name: "Nome (A–Z)",
} as const;
export type SortKey = keyof typeof SORTS;

export type CatalogQuery = {
  q?: string;
  category?: string;
  brand?: string;
  inStock?: boolean;
  offers?: boolean;
  isNew?: boolean;
  featured?: boolean;
  sort?: SortKey;
  limit?: number;
  offset?: number;
};

export async function searchCatalog(query: CatalogQuery): Promise<{ items: CatalogItem[]; total: number; error?: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_catalog", {
    p_q: query.q || null,
    p_category: query.category || null,
    p_brand: query.brand || null,
    p_availability: query.inStock ? "in_stock" : null,
    p_offers: Boolean(query.offers),
    p_new: Boolean(query.isNew),
    p_featured: Boolean(query.featured),
    p_sort: query.sort ?? null,
    p_limit: query.limit ?? 24,
    p_offset: query.offset ?? 0,
  });
  if (error) return { items: [], total: 0, error: error.message };
  const items = (data ?? []) as CatalogItem[];
  return { items, total: Number(items[0]?.total_count ?? 0) };
}

/** Itens do catálogo por id, preservando a ordem pedida. */
export async function catalogByIds(ids: string[]): Promise<CatalogItem[]> {
  if (!ids.length) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("v_catalog")
    .select("id, sku, name, slug, short_description, category_id, category_name, category_slug, brand_id, brand_name, brand_slug, unit, min_order_qty, order_multiple, is_featured, launched_at, public_price, public_suggested_retail_price, availability, cover_image")
    .in("id", ids);
  const byId = new Map(((data ?? []) as Omit<CatalogItem, "on_promotion" | "is_new">[]).map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const r = byId.get(id);
    return r ? [{ ...r, on_promotion: false, is_new: false }] : [];
  });
}

/** Preços do cliente aprovado para vários produtos (um único round-trip). Outros perfis: mapa vazio. */
export async function pricesFor(ids: string[], viewer: Viewer): Promise<Map<string, PriceQuote>> {
  if (viewer !== "approved" || !ids.length) return new Map();
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_prices", { p_products: Array.from(new Set(ids)) });
  return new Map(((data ?? []) as PriceQuote[]).filter(Boolean).map((p) => [p.product_id, p]));
}

export async function favoriteIds(viewer: Viewer): Promise<Set<string>> {
  if (viewer === "visitor" || viewer === "staff") return new Set();
  const supabase = await createClient();
  const { data } = await supabase.from("favorites").select("product_id");
  return new Set(((data ?? []) as { product_id: string }[]).map((f) => f.product_id));
}

export type CategoryNode = { id: string; name: string; slug: string; parent_id: string | null; children: CategoryNode[] };

export const getCategoryTree = cache(async (): Promise<CategoryNode[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("categories")
    .select("id, name, slug, parent_id, sort_order")
    .eq("active", true)
    .order("sort_order")
    .order("name");
  return buildTree((data ?? []) as Omit<CategoryNode, "children">[]);
});

export type TreeNode<T> = T & { children: TreeNode<T>[] };

export function buildTree<T extends { id: string; parent_id: string | null }>(rows: T[]): TreeNode<T>[] {
  type Node = TreeNode<T>;
  const nodes = new Map<string, Node>(rows.map((r) => [r.id, { ...r, children: [] }]));
  const roots: Node[] = [];
  for (const n of nodes.values()) {
    const parent = n.parent_id ? nodes.get(n.parent_id) : undefined;
    if (parent) parent.children.push(n);
    else roots.push(n);
  }
  return roots;
}

export const getBrands = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("brands").select("id, name, slug, is_own_brand").eq("active", true).order("name");
  return (data ?? []) as { id: string; name: string; slug: string; is_own_brand: boolean }[];
});

/** URL pública de uma imagem do bucket "products". */
export function productImageUrl(path: string | null | undefined): string | null {
  return path ? productImageUrlClient(path) : null;
}
