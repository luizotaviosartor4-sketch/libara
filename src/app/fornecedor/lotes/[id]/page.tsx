import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { LotFiles, type LotFile } from "@/app/admin/lotes/[id]/files";
import { Alert, Badge, buttonClass, Card, HeroArt } from "@/components/ui";
import { requireSupplier } from "@/lib/auth/session";
import { CONDITIONS, dateOnly, type Condition } from "@/lib/lots";
import { formatQty } from "@/lib/products";
import { SALE_STEPS, soldShare, STAGES, type SupplierLotFull } from "@/lib/supplier-area";
import { photoLinks, talkUrl } from "@/lib/supplier-data";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDate } from "@/lib/utils/format";
import { addPhotoAction, removePhotoAction } from "../../actions";

export const metadata: Metadata = { title: "Lote" };

export default async function MyLotPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ novo?: string }> }) {
  await requireSupplier();
  const [{ id }, { novo }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data, error } = await (await createClient()).rpc("supplier_lot", { p_id: id });
  if (error) throw new Error(error.message);
  const l = data as unknown as SupplierLotFull | null;
  if (!l) notFound();
  const [links, talk] = await Promise.all([photoLinks(l.photos.map((p) => p.path)), talkUrl(`Olá! Quero falar sobre o meu lote "${l.title}".`)]);
  const s = STAGES[l.stage], share = soldShare(l), q = (n: number) => formatQty(n, l.unit);
  const files = l.photos.map((p): LotFile => ({ id: p.id, kind: "photo", name: "Foto", url: links.get(p.path) ?? null }));
  const photos = (l.editable || files.length > 0) && (
    <LotFiles lotId={l.id} files={files} canWrite={l.editable} own={{ ids: l.photos.filter((p) => p.mine).map((p) => p.id), add: addPhotoAction, remove: removePhotoAction, hint: "Foto ajuda a vender. Mostre a mercadoria, a etiqueta e a embalagem." }} />
  );
  const facts: [string, string | null | undefined][] = [
    ["Categoria", l.category], ["Condição", l.condition && CONDITIONS[l.condition as Condition]], ["Onde está", l.place],
    ["Disponível até", l.until && dateOnly(l.until)], ["Regra de revenda", l.rule], ["Enviado em", formatDate(l.at)],
  ];
  return (
    <div className="space-y-5">
      <Link href="/fornecedor" className="back-link">Voltar para meus lotes</Link>
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <Badge tone={s.tone}>{s.label}</Badge>
          <h1 className="mt-2 break-words pr-8 text-2xl font-bold leading-tight sm:text-3xl">{l.title}</h1>
          <p className="mt-2 max-w-xl text-sm text-navy-100">{s.text}</p>
          {l.price !== null && <p className="mt-5"><span className="text-3xl font-semibold tabular-nums tracking-tight">{formatBRL(l.price)}</span><span className="block text-sm text-navy-100">é o que você pediu por unidade</span></p>}
        </div>
      </section>
      {novo && <Alert tone="success" title="Recebemos a sua mercadoria">A equipe da LIBARA vai conferir. {files.length ? "" : "Agora mande algumas fotos: elas ajudam na análise e na venda."}</Alert>}
      {novo && photos}
      {l.missing.length > 0 && !novo && <Alert tone="warning" title="Ainda falta informar">{l.missing.join(", ").replace(/^./, (c) => c.toUpperCase())}. {talk ? "Mande para a LIBARA pelo WhatsApp." : "A equipe da LIBARA vai pedir para você."}</Alert>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          <Card className="p-5">
            <h2 className="font-semibold text-navy-950">Quantidade</h2>
            {l.sold > 0 && <div className="mt-4"><div aria-hidden className="h-2 overflow-hidden rounded-full bg-neutral-100"><div className="h-full rounded-full bg-orange-500" style={{ width: `${Math.max(share, 2)}%` }} /></div><p className="mt-1.5 text-sm text-neutral-600">{share}% já vendido</p></div>}
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 text-sm sm:grid-cols-4">
              {([["Restam", l.left], ["Aguardando", l.hold], ["Vendido", l.sold], ["Para separar", l.prepare]] as const).filter(([k, n]) => k === "Restam" || n > 0).map(([k, n]) => (
                <div key={k}><dt className="text-neutral-600">{k}</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums text-navy-950">{q(n)}</dd></div>
              ))}
            </dl>
            {l.hold > 0 && <p className="mt-3 text-sm text-neutral-600">Aguardando: há pedido feito, falta a LIBARA confirmar.</p>}
          </Card>
          {l.sales.length > 0 && (
            <Card className="p-5">
              <h2 className="font-semibold text-navy-950">Vendas</h2>
              {l.prepare > 0 && <p className="mt-1 text-sm text-neutral-600">Separe o que está marcado. A LIBARA combina a retirada com você.</p>}
              <ul className="mt-2 divide-y divide-neutral-100">
                {l.sales.map((v) => (
                  <li key={v.number} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="min-w-0"><span className="block font-medium tabular-nums text-navy-950">{q(v.quantity)}</span><span className="block text-neutral-600">{v.number}{v.at && ` · ${formatDate(v.at)}`}</span></span>
                    <span className="shrink-0"><Badge tone={SALE_STEPS[v.step].tone}>{SALE_STEPS[v.step].label}</Badge></span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {!novo && photos}
        </div>
        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="font-semibold text-navy-950">Dados do lote</h2>
            {l.description && <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-neutral-800">{l.description}</p>}
            <dl className="mt-3 space-y-3 text-sm">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-neutral-600">{k}</dt><dd className="break-words text-neutral-900">{v}</dd></div>)}</dl>
            <p className="mt-4 border-t border-neutral-100 pt-3 text-sm text-neutral-600">Algo mudou ou está errado? Avise a LIBARA antes de vender por fora.</p>
            {talk && <a href={talk} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "md", "mt-3 w-full")}><MessageCircle aria-hidden className="h-4 w-4" />Falar com a LIBARA</a>}
          </Card>
        </div>
      </div>
    </div>
  );
}
