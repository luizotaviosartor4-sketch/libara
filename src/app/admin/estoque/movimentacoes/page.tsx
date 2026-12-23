import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { FilterSelect } from "../../funil/filter-select";
import { MovementRow } from "../parts";

export const metadata: Metadata = { title: "Histórico do estoque" };

const PATH = "/admin/estoque/movimentacoes";
const PAGE_SIZE = 40;
const TYPES = {
  entradas: ["purchase_in", "return_in", "adjustment_in", "cancel_in"], saidas: ["adjustment_out", "sale_out"], contagens: ["inventory"],
} as const;
const KINDS = [{ id: "entradas", name: "Entradas" }, { id: "saidas", name: "Saídas" }, { id: "contagens", name: "Contagens e acertos" }];
const PERIODS = [{ id: "7", name: "Últimos 7 dias" }, { id: "30", name: "Últimos 30 dias" }, { id: "90", name: "Últimos 90 dias" }];

export default async function MovementsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaff("inventory.read");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const kind = KINDS.find((k) => k.id === one("tipo"))?.id ?? "";
  const period = PERIODS.find((p) => p.id === one("periodo"))?.id ?? "";
  const product = /^[0-9a-f-]{36}$/i.test(one("produto")) ? one("produto") : "";
  const page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1);
  const supabase = await createClient();
  let list = supabase.from("stock_movements").select("id, type, reason, quantity, unit_cost, balance_after, note, reversal_of, created_at, created_by, product_id, products!inner(name, unit), suppliers(legal_name, trade_name)", { count: "exact" });
  if (kind) list = list.in("type", TYPES[kind as keyof typeof TYPES]);
  if (period) list = list.gte("created_at", new Date(Date.now() - Number(period) * 86_400_000).toISOString());
  if (product) list = list.eq("product_id", product);
  const [{ data, count, error }, team, chosen] = await Promise.all([
    list.order("id", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.from("profiles").select("id, full_name, email").eq("kind", "staff"),
    product ? supabase.from("products").select("name").eq("id", product).maybeSingle() : null,
  ]);
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  if (team.error) throw new Error(team.error.message);
  const rows = data ?? [];
  // O lançamento que desfaz é sempre mais novo: pode ter ficado na página anterior.
  const reversed = rows.length ? await supabase.from("stock_movements").select("reversal_of").in("reversal_of", rows.map((r) => r.id)) : null;
  if (reversed?.error) throw new Error(reversed.error.message);
  const undone = new Set(reversed?.data.map((r) => r.reversal_of));
  const person = new Map(team.data.map((p) => [p.id, p.full_name || String(p.email)]));
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const pageHref = (n: number) => `${PATH}?${new URLSearchParams({ ...(kind && { tipo: kind }), ...(period && { periodo: period }), ...(product && { produto: product }), pagina: String(n) })}`;
  return (
    <div className="max-w-4xl space-y-5">
      <Link href={product ? `/admin/estoque/${product}` : "/admin/estoque"} className="block w-fit text-sm font-medium text-accent-700 hover:underline">{product ? "Voltar para o produto" : "Voltar para o estoque"}</Link>
      <PageHeader title="Histórico do estoque" description={chosen?.data?.name ?? "Tudo o que entrou, saiu ou foi acertado."} />
      <div className="grid max-w-md grid-cols-2 gap-3">
        <FilterSelect light path={PATH} name="tipo" label="Tipo" all="Todos" value={kind} options={KINDS} />
        <FilterSelect light path={PATH} name="periodo" label="Período" all="Desde o início" value={period} options={PERIODS} />
      </div>
      <Card className="px-5 py-2">
        {rows.length ? (
          <ol key={`${kind}-${period}-${page}`} className="divide-y divide-neutral-100">
            {rows.map((m) => (
              <MovementRow key={m.id} unit={m.products.unit} m={{ ...m, who: person.get(m.created_by ?? "") ?? "Sistema", supplier: m.suppliers?.trade_name || m.suppliers?.legal_name, undone: undone.has(m.id),
                ...(!product && { product: { href: `/admin/estoque/${m.product_id}`, name: m.products.name } }) }} />
            ))}
          </ol>
        ) : <p className="py-6 text-center text-sm text-neutral-600">Nenhum lançamento {kind || period ? "com estes filtros" : "ainda"}.</p>}
      </Card>
      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm text-neutral-600">
          {page > 1 && <ButtonLink href={pageHref(page - 1)} variant="outline" size="sm">Anterior</ButtonLink>}
          Página {page} de {pages}
          {page < pages && <ButtonLink href={pageHref(page + 1)} variant="outline" size="sm">Próxima</ButtonLink>}
        </nav>
      )}
    </div>
  );
}
