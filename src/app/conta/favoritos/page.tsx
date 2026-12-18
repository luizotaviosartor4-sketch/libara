import type { Metadata } from "next";
import { ButtonLink, Card } from "@/components/ui";
import { ProductGrid } from "@/components/store/product-card";
import { catalogByIds, pricesFor, viewerOf } from "@/lib/catalog";
import { requireCustomer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Favoritos" };

export default async function FavoritesPage() {
  const session = await requireCustomer();
  const viewer = viewerOf(session);
  const supabase = await createClient();
  const { data } = await supabase.from("favorites").select("product_id").order("created_at", { ascending: false });
  const ids = ((data ?? []) as { product_id: string }[]).map((f) => f.product_id);
  const items = await catalogByIds(ids); // produtos desativados somem da lista
  const prices = await pricesFor(items.map((i) => i.id), viewer);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-navy-950">Favoritos</h1>
        <p className="mt-1 text-sm text-neutral-500">Produtos que a sua empresa salvou para comprar de novo.</p>
      </div>
      {items.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="font-medium text-navy-950">Nenhum favorito ainda</p>
          <p className="mt-1 text-sm text-neutral-500">Toque no coração de um produto para salvá-lo aqui.</p>
          <ButtonLink href="/produtos" className="mt-5">Ver catálogo</ButtonLink>
        </Card>
      ) : (
        <ProductGrid items={items} prices={prices} viewer={viewer} favorites={new Set(ids)} />
      )}
    </div>
  );
}
