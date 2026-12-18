import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { Alert, Badge, Card } from "@/components/ui";
import { PageHeader } from "@/components/admin";
import { ConfirmButton } from "@/components/admin/submit-button";
import { ProductImage } from "@/components/store/product-image";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDateTime } from "@/lib/utils/format";
import { deleteImageAction, setCoverImageAction, toggleProductActiveAction } from "../actions";
import { brandOptions, categoryOptions } from "../options";
import { ProductForm, type ProductFormValues } from "../product-form";
import { ImageUpload } from "./image-upload";

export const metadata: Metadata = { title: "Produto" };

export default async function EditProductPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ criado?: string }>;
}) {
  const session = await requireStaff("products.read");
  const { id } = await params;
  const { criado } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: product }, { data: images }, { data: cost }, categories, brands] = await Promise.all([
    supabase.from("products").select("*").eq("id", id).maybeSingle(),
    supabase.from("product_images").select("id, storage_path, alt, sort_order").eq("product_id", id).order("sort_order"),
    supabase.from("product_costs").select("average_cost, last_cost, updated_at").eq("product_id", id).maybeSingle(),
    categoryOptions(),
    brandOptions(),
  ]);
  if (!product) notFound();

  const p = product as ProductFormValues & {
    id: string; stock_quantity: number; reserved_quantity: number; updated_at: string; created_at: string;
  };
  const canWrite = can(session, "products.write");
  const imgs = (images ?? []) as { id: string; storage_path: string; alt: string | null }[];
  const c = cost as { average_cost: number; last_cost: number | null; updated_at: string } | null;
  const margin = c && Number(c.average_cost) > 0 && p.base_price ? (1 - Number(c.average_cost) / Number(p.base_price)) * 100 : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title={p.name}
        description={`SKU ${p.sku} · atualizado em ${formatDateTime(p.updated_at)}`}
        back={{ href: "/admin/produtos", label: "Produtos" }}
        actions={
          <>
            {p.active ? <Badge tone="green">Ativo</Badge> : <Badge>Inativo</Badge>}
            {p.active && (
              <Link href={`/produto/${p.slug}`} target="_blank" className="inline-flex items-center gap-1 text-sm text-accent-700 hover:underline">
                Ver na loja <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}
            {canWrite && (
              <form action={toggleProductActiveAction}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="active" value={String(!p.active)} />
                <ConfirmButton variant="outline" size="sm" message={p.active ? "Desativar este produto? Ele some da loja." : "Reativar este produto na loja?"}>
                  {p.active ? "Desativar" : "Reativar"}
                </ConfirmButton>
              </form>
            )}
          </>
        }
      />

      {criado && <Alert tone="success">Produto cadastrado. Agora envie as fotos e registre a entrada de estoque.</Alert>}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-neutral-500">Estoque disponível</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{p.stock_quantity - p.reserved_quantity} {p.unit}</p>
          <p className="text-xs text-neutral-500">{p.stock_quantity} em estoque · {p.reserved_quantity} reservado · mínimo {p.min_stock}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-neutral-500">Preço de tabela</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{formatBRL(p.base_price)}</p>
          {p.suggested_retail_price && <p className="text-xs text-neutral-500">Sugerido para revenda: {formatBRL(p.suggested_retail_price)}</p>}
        </Card>
        <Card className="p-5">
          <p className="text-sm text-neutral-500">Custo médio</p>
          {c ? (
            <>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatBRL(c.average_cost)}</p>
              <p className="text-xs text-neutral-500">
                {margin !== null ? `Margem bruta sobre a tabela: ${margin.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "Sem entradas registradas"}
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm text-neutral-500">Sem acesso ou sem entradas registradas.</p>
          )}
        </Card>
      </div>

      <Card className="space-y-4 p-6">
        <div>
          <h2 className="font-semibold text-navy-950">Fotos</h2>
          <p className="mt-1 text-sm text-neutral-500">A primeira foto é a capa na loja. JPG, PNG ou WebP até 5 MB.</p>
        </div>
        {imgs.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {imgs.map((img, i) => (
              <li key={img.id} className="overflow-hidden rounded-lg border border-neutral-200 bg-white">
                <ProductImage path={img.storage_path} alt={img.alt ?? p.name} className="aspect-square w-full p-2" />
                <div className="flex items-center justify-between gap-1 border-t border-neutral-100 px-2 py-1.5 text-xs">
                  {i === 0 ? <span className="font-medium text-accent-700">Capa</span> : canWrite ? (
                    <form action={setCoverImageAction}>
                      <input type="hidden" name="image_id" value={img.id} />
                      <input type="hidden" name="product_id" value={p.id} />
                      <button className="text-neutral-600 hover:text-navy-950">Tornar capa</button>
                    </form>
                  ) : <span />}
                  {canWrite && (
                    <form action={deleteImageAction}>
                      <input type="hidden" name="image_id" value={img.id} />
                      <ConfirmButton variant="ghost" size="sm" className="h-6 px-1.5 text-xs text-red-600" message="Excluir esta foto?">Excluir</ConfirmButton>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-neutral-500">Nenhuma foto ainda.</p>
        )}
        {canWrite && <ImageUpload productId={p.id} />}
      </Card>

      {canWrite ? (
        <ProductForm product={p} categories={categories} brands={brands} />
      ) : (
        <Alert tone="info">Você pode consultar este produto, mas não tem permissão para editá-lo.</Alert>
      )}
    </div>
  );
}
