import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { productImageUrl, type CatalogItem } from "@/lib/catalog";

/** Sugestões da busca: até 6 produtos + categorias e marcas com o termo no nome. */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ suggestions: [] });

  const supabase = await createClient();
  const like = `%${q.replace(/[%_\\,()*]/g, " ")}%`;
  const [products, categories, brands] = await Promise.all([
    supabase.rpc("search_catalog", { p_q: q, p_sort: "relevance", p_limit: 6 }),
    supabase.from("categories").select("name, slug").eq("active", true).ilike("name", like).limit(3),
    supabase.from("brands").select("name, slug").eq("active", true).ilike("name", like).limit(2),
  ]);

  const suggestions = [
    ...((categories.data ?? []) as { name: string; slug: string }[]).map((c) => ({
      kind: "category" as const, label: c.name, href: `/produtos?categoria=${c.slug}`,
    })),
    ...((brands.data ?? []) as { name: string; slug: string }[]).map((b) => ({
      kind: "brand" as const, label: b.name, href: `/produtos?marca=${b.slug}`,
    })),
    ...((products.data ?? []) as CatalogItem[]).map((p) => ({
      kind: "product" as const,
      label: p.name,
      sub: [p.brand_name, `SKU ${p.sku}`].filter(Boolean).join(" · "),
      href: `/produto/${p.slug}`,
      image: productImageUrl(p.cover_image),
    })),
  ];

  return NextResponse.json({ suggestions }, { headers: { "Cache-Control": "private, max-age=30" } });
}
