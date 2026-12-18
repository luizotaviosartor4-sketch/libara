import type { Metadata } from "next";
import { Badge, Card } from "@/components/ui";
import { EmptyState, PageHeader } from "@/components/admin";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { CatalogTabs } from "../tabs";
import { BrandForm, EditableBrand } from "./brand-form";

export const metadata: Metadata = { title: "Marcas" };

type Brand = { id: string; name: string; slug: string; is_own_brand: boolean; active: boolean };

export default async function BrandsPage() {
  const session = await requireStaff("products.read");
  const canWrite = can(session, "products.write");
  const supabase = await createClient();
  const [{ data }, { data: counts }] = await Promise.all([
    supabase.from("brands").select("id, name, slug, is_own_brand, active").order("name"),
    supabase.from("products").select("brand_id").eq("active", true),
  ]);
  const count = new Map<string, number>();
  for (const r of (counts ?? []) as { brand_id: string | null }[]) if (r.brand_id) count.set(r.brand_id, (count.get(r.brand_id) ?? 0) + 1);
  const brands = (data ?? []) as Brand[];

  return (
    <div className="space-y-6">
      <PageHeader title="Catálogo" description="Marcas aparecem no filtro da loja e podem receber descontos próprios." />
      <CatalogTabs active="marcas" />
      {canWrite && (
        <Card className="p-6">
          <h2 className="mb-4 font-semibold text-navy-950">Nova marca</h2>
          <BrandForm />
        </Card>
      )}
      {brands.length === 0 ? <EmptyState title="Nenhuma marca cadastrada" /> : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-neutral-100">
            {brands.map((b) => {
              const info = (
                <div>
                  <p className="flex flex-wrap items-center gap-2 font-medium text-neutral-900">
                    {b.name}
                    {b.is_own_brand && <Badge tone="green">Marca própria</Badge>}
                    {!b.active && <Badge>Inativa</Badge>}
                  </p>
                  <p className="text-xs text-neutral-500">/{b.slug} · {count.get(b.id) ?? 0} produtos ativos</p>
                </div>
              );
              return <li key={b.id} className="px-4 py-3">{canWrite ? <EditableBrand brand={b}>{info}</EditableBrand> : info}</li>;
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
