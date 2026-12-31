import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Package } from "lucide-react";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { Fold } from "@/components/ui/fold";
import { PageHeader } from "@/components/ui/page-header";
import { SupplyScene } from "@/components/ui/supply-scene";
import { requireSupplier } from "@/lib/auth/session";
import { formatQty } from "@/lib/products";
import { groupLots, lotLine, soldShare, STAGES, type SupplierLot } from "@/lib/supplier-area";
import { photoLinks } from "@/lib/supplier-data";
import { formatBRL } from "@/lib/utils/format";
import { myLots } from "./data";

export const metadata: Metadata = { title: "Meus lotes" };

export default async function MyLotsPage() {
  const { supplier } = await requireSupplier();
  const lots = await myLots(), photos = await photoLinks(lots.map((l) => l.cover)), groups = groupLots(lots);
  const list = (items: SupplierLot[]) => (
    <ul className="stagger-list grid gap-3 md:grid-cols-2">
      {items.map((l) => <li key={l.id}><LotCard lot={l} photo={l.cover ? photos.get(l.cover) : undefined} /></li>)}
    </ul>
  );
  return (
    <div className="space-y-6">
      <PageHeader title={supplier.name} description={lots.length ? "Acompanhe cada lote, da análise até a venda." : "Aqui você acompanha a sua mercadoria, da análise até a venda."}>
        {lots.length > 0 && <ButtonLink href="/fornecedor/oferecer">Oferecer mercadoria</ButtonLink>}
      </PageHeader>
      {groups.map((g) => (g.key === "done" ? (
        <Fold key={g.key} plain title={g.title} note={`${g.items.length} ${g.items.length === 1 ? "lote" : "lotes"}`} open={groups.length === 1}>{list(g.items)}</Fold>
      ) : (
        <section key={g.key} aria-labelledby={`g-${g.key}`}>
          <h2 id={`g-${g.key}`} className="mb-3 flex items-center gap-2 font-semibold text-navy-950">{g.title}<span className="text-sm font-normal tabular-nums text-neutral-600">{g.items.length}</span></h2>
          {list(g.items)}
        </section>
      )))}
      {!lots.length && (
        <Card className="px-6 pb-9 pt-7 text-center">
          <SupplyScene className="mx-auto w-56" />
          <h2 className="mt-4 text-lg font-semibold text-navy-950">Nenhum lote ainda</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-neutral-600">Conte o que está parado no seu estoque. A LIBARA confere e procura lojistas.</p>
          <ButtonLink href="/fornecedor/oferecer" className="mt-5">Oferecer mercadoria</ButtonLink>
        </Card>
      )}
    </div>
  );
}

function LotCard({ lot: l, photo }: { lot: SupplierLot; photo?: string }) {
  const s = STAGES[l.stage], share = soldShare(l);
  return (
    <Link href={`/fornecedor/lotes/${l.id}`} className="group flex h-full flex-col rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]">
      <span className="flex gap-3.5">
        <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-orange-50 text-orange-700">
          {photo ? <img src={photo} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <Package aria-hidden className="h-6 w-6" />}
        </span>
        <span className="min-w-0 flex-1">
          <Badge tone={s.tone}>{s.label}</Badge>
          <span className="mt-1.5 block break-words font-semibold leading-snug text-navy-950">{l.title}</span>
          <span className="mt-0.5 block text-sm tabular-nums text-neutral-600">{lotLine(l)}</span>
          {l.price !== null && <span className="block text-sm tabular-nums text-neutral-600">Você pediu {formatBRL(l.price)} cada</span>}
        </span>
        <ArrowRight aria-hidden className="mt-1 h-4 w-4 shrink-0 text-neutral-400 transition group-hover:translate-x-0.5" />
      </span>
      {l.sold > 0 && l.stage !== "sold" && <span aria-hidden className="mt-3 block h-1.5 overflow-hidden rounded-full bg-neutral-100"><span className="block h-full rounded-full bg-orange-500" style={{ width: `${Math.max(share, 3)}%` }} /></span>}
      {l.prepare > 0 && <span className="mt-3 block rounded-xl bg-orange-50 px-3 py-2.5 text-sm font-medium text-orange-900">Separe {formatQty(l.prepare, l.unit)}</span>}
      {l.missing.length > 0 && l.stage === "fix" && <span className="mt-3 block text-sm text-neutral-800">Falta: {l.missing.join(", ")}.</span>}
    </Link>
  );
}
