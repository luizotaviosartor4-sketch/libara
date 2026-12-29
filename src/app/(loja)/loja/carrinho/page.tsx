import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert, ButtonLink, Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { TruckScene } from "@/components/ui/truck-scene";
import { requireCustomer } from "@/lib/auth/session";
import { addressLines } from "@/lib/orders";
import { isBuyer, loadCart, storeIsOpen } from "@/lib/store-data";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { CartView } from "./cart-view";
import { UndoRemoval } from "./undo";

export const metadata: Metadata = { title: "Carrinho", robots: { index: false } };

export default async function CartPage({ searchParams }: { searchParams: Promise<{ faltou?: string }> }) {
  const session = await requireCustomer();
  if (!isBuyer(session) || !(await storeIsOpen())) redirect("/loja");
  const supabase = await createClient();
  const [cart, addresses, { faltou }] = await Promise.all([
    loadCart(), supabase.from("customer_addresses").select("*").order("is_default_shipping", { ascending: false }).order("created_at"), searchParams,
  ]);
  if (addresses.error) throw new Error(addresses.error.message);
  const items = cart?.items ?? [];
  const missing = Math.trunc(Number(faltou)) || 0;
  return (
    <div className="space-y-5">
      <PageHeader title="Carrinho" description={items.length ? `${items.length} ${items.length === 1 ? "produto" : "produtos"} · ${formatBRL(cart!.total)}` : "Seus produtos ficam guardados aqui até você enviar o pedido."} />
      {missing > 0 && <Alert tone="warning" title={missing === 1 ? "1 produto ficou de fora" : `${missing} produtos ficaram de fora`}>Acabou o estoque ou a quantidade do pedido anterior não está disponível agora.</Alert>}
      <UndoRemoval items={items.map(({ id, name, quantity }) => ({ id, name, quantity }))} />
      {items.length ? (
        <CartView cart={cart!} recipient={session.customer!.trade_name || session.customer!.legal_name}
          addresses={addresses.data.map((a) => ({ id: a.id, label: a.label, lines: [a.recipient, ...addressLines(a)] }))} />
      ) : (
        <Card className="px-6 pb-9 pt-7 text-center">
          <TruckScene className="mx-auto w-56" />
          <h2 className="mt-4 text-lg font-semibold text-navy-950">Seu carrinho está vazio</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-neutral-600">Escolha os produtos na loja. Para repetir uma compra, abra um pedido antigo.</p>
          <div className="mt-5 flex justify-center gap-2.5"><ButtonLink href="/loja">Ver a loja</ButtonLink><ButtonLink href="/conta/pedidos" variant="outline">Meus pedidos</ButtonLink></div>
        </Card>
      )}
    </div>
  );
}
