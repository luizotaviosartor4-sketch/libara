import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge, ButtonLink, Card, Input, Select } from "@/components/ui";
import { EmptyState, PageHeader, Table, Td, Th } from "@/components/admin";
import { ProductImage } from "@/components/store/product-image";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { CatalogTabs } from "./tabs";

export const metadata: Metadata = { title: "Produtos" };
const PAGE_SIZE = 30;

type Row = {
  id: string; sku: string; name: string; base_price: number; stock_quantity: number; reserved_quantity: number;
  min_stock: number; active: boolean; is_featured: boolean; unit: string;
  category: { name: string } | null; brand: { name: string } | null;
  images: { storage_path: string; sort_order: number }[];
};

export default async function AdminProductsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; categoria?: string; marca?: string; status?: string; estoque?: string; page?: string }>;
}) {
  const session = await requireStaff("products.read");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number(sp.page) || 1);
  const status = sp.status === "inactive" ? "inactive" : sp.status === "all" ? "all" : "active";

  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select("id, sku, name, base_price, stock_quantity, reserved_quantity, min_stock, active, is_featured, unit, category:categories(name), brand:brands(name), images:product_images(storage_path, sort_order)", { count: "exact" })
    .order("name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status !== "all") query = query.eq("active", status === "active");
  if (sp.categoria) query = query.eq("category_id", sp.categoria);
  if (sp.marca) query = query.eq("brand_id", sp.marca);
  if (q) {
    const safe = q.replace(/[%,()*\\]/g, " ");
    query = query.or(`name.ilike.%${safe}%,sku.ilike.${safe}%,ean.eq.${safe.replace(/\D/g, "") || "0"}`);
  }

  const [{ data, count, error }, { data: categories }, { data: brands }] = await Promise.all([
    query,
    supabase.from("categories").select("id, name").order("name"),
    supabase.from("brands").select("id, name").order("name"),
  ]);
  let rows = (data ?? []) as unknown as Row[];
  if (sp.estoque === "baixo") rows = rows.filter((r) => r.stock_quantity - r.reserved_quantity <= r.min_stock);
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const canWrite = can(session, "products.write");
  const qs = (p: number) => {
    const u = new URLSearchParams(Object.entries({ ...sp, page: String(p) }).filter(([, v]) => v) as [string, string][]);
    return `?${u}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Catálogo" description="Produtos, categorias e marcas exibidos na loja."
        actions={canWrite && <ButtonLink href="/admin/produtos/novo"><Plus className="h-4 w-4" /> Novo produto</ButtonLink>} />
      <CatalogTabs active="produtos" />

      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_180px_160px_140px_150px_auto]">
        <Input name="q" defaultValue={q} placeholder="Nome, SKU ou EAN" aria-label="Buscar produtos" />
        <Select name="categoria" defaultValue={sp.categoria ?? ""} aria-label="Categoria">
          <option value="">Todas as categorias</option>
          {((categories ?? []) as { id: string; name: string }[]).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select name="marca" defaultValue={sp.marca ?? ""} aria-label="Marca">
          <option value="">Todas as marcas</option>
          {((brands ?? []) as { id: string; name: string }[]).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
        <Select name="status" defaultValue={status} aria-label="Situação">
          <option value="active">Ativos</option>
          <option value="inactive">Inativos</option>
          <option value="all">Todos</option>
        </Select>
        <Select name="estoque" defaultValue={sp.estoque ?? ""} aria-label="Estoque">
          <option value="">Qualquer estoque</option>
          <option value="baixo">Estoque baixo</option>
        </Select>
        <button className="h-[42px] rounded-lg border border-neutral-300 bg-white px-4 text-sm hover:bg-neutral-50">Filtrar</button>
      </form>

      {error ? (
        <Card className="p-6 text-sm text-red-700">Erro ao carregar produtos: {error.message}</Card>
      ) : rows.length === 0 ? (
        <EmptyState title={q || sp.categoria || sp.marca ? "Nenhum produto encontrado" : "Nenhum produto cadastrado"}>
          {canWrite && !q && <Link href="/admin/produtos/novo" className="font-medium text-accent-700">Cadastrar o primeiro produto</Link>}
        </EmptyState>
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <thead>
              <tr><Th className="w-16" /><Th>Produto</Th><Th>Categoria / marca</Th><Th className="text-right">Preço de tabela</Th><Th className="text-right">Estoque</Th><Th>Situação</Th></tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {rows.map((p) => {
                const available = p.stock_quantity - p.reserved_quantity;
                const cover = [...p.images].sort((a, b) => a.sort_order - b.sort_order)[0]?.storage_path;
                return (
                  <tr key={p.id} className="hover:bg-neutral-50/60">
                    <Td><ProductImage path={cover} alt="" className="h-12 w-12 rounded border border-neutral-100" /></Td>
                    <Td>
                      <Link href={`/admin/produtos/${p.id}`} className="font-medium text-neutral-900 hover:text-accent-700">{p.name}</Link>
                      <p className="text-xs text-neutral-500">SKU {p.sku}</p>
                    </Td>
                    <Td className="text-neutral-600">
                      <p>{p.category?.name ?? <span className="text-neutral-400">Sem categoria</span>}</p>
                      <p className="text-xs text-neutral-500">{p.brand?.name}</p>
                    </Td>
                    <Td className="text-right tabular-nums">{formatBRL(p.base_price)}</Td>
                    <Td className="text-right tabular-nums">
                      <span className={available <= 0 ? "text-red-600" : available <= p.min_stock ? "text-amber-700" : ""}>{available} {p.unit}</span>
                      {p.reserved_quantity > 0 && <p className="text-xs text-neutral-500">{p.reserved_quantity} reservado</p>}
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {p.active ? <Badge tone="green">Ativo</Badge> : <Badge>Inativo</Badge>}
                        {p.is_featured && <Badge tone="blue">Destaque</Badge>}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <div className="flex items-center justify-between border-t border-neutral-100 px-4 py-3 text-xs text-neutral-500">
            <span>{count} {count === 1 ? "produto" : "produtos"}</span>
            {totalPages > 1 && (
              <span className="flex gap-3">
                {page > 1 && <Link className="text-accent-700" href={qs(page - 1)}>Anterior</Link>}
                <span>Página {page} de {totalPages}</span>
                {page < totalPages && <Link className="text-accent-700" href={qs(page + 1)}>Próxima</Link>}
              </span>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
