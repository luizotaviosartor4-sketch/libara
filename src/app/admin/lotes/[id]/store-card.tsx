"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Check, Store } from "lucide-react";
import { Alert, Badge, Button, buttonClass, Card, Field, Input, inputClass } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { parseMoney } from "@/lib/crm/leads";
import { formatQty, unitLabel } from "@/lib/products";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { cn, formatBRL } from "@/lib/utils/format";
import { addPhotoAction, setProductActiveAction } from "../../produtos/actions";
import { Margin } from "../../produtos/product-form";
import { lotToStoreAction } from "../actions";

export type StoreProduct = { id: string; name: string; description: string | null; sku: string; price: number; retail: number | null; min: number; active: boolean; available: number; reserved: number; photos: number; offers: boolean };
export type StoreLot = { id: string; title: string; description: string | null; cost: number; min: number | null; unit: string; quantity: number };
type Photo = { id: string; url: string };

const reais = (n: number | null) => (n === null ? "" : n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const qty = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

/** O lote na loja: um toque cria o produto; a quantidade e a situação seguem o lote. */
export function StoreCard({ lot, product: p, photos, facts, live, canSell, storeOpen, waiting }: {
  lot: StoreLot; product: StoreProduct | null; photos: Photo[]; facts: [string, string][];
  /** Aparece na vitrine agora (produto ativo e lote em ordem). */
  live: boolean; canSell: boolean; storeOpen: boolean; /** ofertas para responder; nulo para quem não vende */ waiting: number | null;
}) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [price, setPrice] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [state, setState] = useState<ActionState>({});
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const err = state.fields ?? {};
  // Se o produto já tem foto, quem cuida delas é a ficha do produto.
  const offered = p?.photos ? [] : photos;
  const say = (text: string, error = false) => setNotice({ key: Date.now(), text, error });

  function show() {
    setPrice(reais(p?.price ?? null)); setPicked(offered.map((f) => f.id)); setState({}); setOpen(true);
  }
  /** As fotos do lote são privadas. Copia só as escolhidas, com a versão pequena da vitrine. */
  async function copyPhotos(product: string) {
    const chosen = offered.filter((f) => picked.includes(f.id));
    let failed = 0;
    for (const [i, photo] of chosen.entries()) {
      setBusy(`Enviando foto ${i + 1} de ${chosen.length}…`);
      try {
        const file = await fetch(photo.url);
        if (!file.ok) throw new Error("foto");
        const bitmap = await createImageBitmap(await file.blob());
        const [full, small] = await Promise.all([shrinkPhoto(bitmap, 1600, 1_400_000), shrinkPhoto(bitmap, 480, 180_000)]);
        bitmap.close();
        const data = new FormData();
        data.set("product_id", product); data.set("full", full, "foto.jpg"); data.set("small", small, "foto-p.jpg");
        if ((await addPhotoAction(data)).error) failed++;
      } catch { failed++; }
    }
    return failed;
  }
  function send(data: FormData) {
    start(async () => {
      setBusy("Colocando na loja…");
      const result = await lotToStoreAction(data).catch((): Awaited<ReturnType<typeof lotToStoreAction>> => ({ error: "Sem conexão. Tente de novo." }));
      const failed = result.product ? await copyPhotos(result.product) : 0;
      start(() => {
        setBusy("");
        if (!result.ok) return setState(result);
        setOpen(false);
        if (failed) say(`Está na loja, mas ${failed === 1 ? "1 foto não foi" : `${failed} fotos não foram`}. Envie pela ficha do produto.`, true);
        else say(p?.active ? "Loja atualizada." : storeOpen ? "Pronto! Já está na loja." : "Pronto! Aparece para os lojistas quando a loja abrir.");
      });
    });
  }
  function takeOff() {
    start(async () => {
      const result = await setProductActiveAction(p!.id, false).catch((): ActionState => ({ error: "Sem conexão. Nada foi alterado." }));
      start(() => { setAsking(false); say(result.error ?? "Saiu da loja.", Boolean(result.error)); });
    });
  }

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-navy-950">Loja</h2>
        {p && <Badge tone={live ? "green" : "neutral"}>{live ? "Na loja" : "Fora da loja"}</Badge>}
      </div>
      {p ? (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-neutral-600">Preço ao lojista</dt><dd className="font-semibold tabular-nums text-navy-950">{formatBRL(p.price)}</dd></div>
            <div><dt className="text-neutral-600">Disponível</dt><dd className="font-semibold tabular-nums text-navy-950">{formatQty(p.available, lot.unit)}</dd></div>
          </dl>
          <p className="mt-2 text-sm text-neutral-700">{p.offers ? "Aceita ofertas dos lojistas." : "Preço fixo, sem ofertas."}</p>
          {waiting !== null && waiting > 0 && <Link href={`/admin/negociacoes/ofertas?lote=${lot.id}`} className={buttonClass("primary", "sm", "mt-3 w-full")}>{waiting === 1 ? "1 oferta para responder" : `${waiting} ofertas para responder`}</Link>}
          {p.reserved > 0 && <p className="mt-2 text-sm text-neutral-700">{formatQty(p.reserved, lot.unit)} em pedidos que ainda não saíram.</p>}
          {p.price <= lot.cost && <div className="mt-3"><Alert tone="warning" title="Sem lucro">O fornecedor pede {formatBRL(lot.cost)}. Reveja o preço da loja.</Alert></div>}
        </>
      ) : <p className="mt-1 text-sm text-neutral-600">Vira um produto que o lojista compra pelo app. Vendeu lá, baixa aqui.</p>}
      {!storeOpen && live && <p className="mt-3 text-sm text-neutral-600">A loja está fechada: por enquanto, só a equipe vê.</p>}
      <div className="mt-4 flex flex-wrap gap-2 empty:hidden">
        {canSell && <Button type="button" className="w-full" variant={p?.active ? "outline" : "primary"} disabled={pending} onClick={show}><Store aria-hidden className="h-4 w-4" /> {!p ? "Colocar na loja" : p.active ? "Mudar preço ou texto" : "Colocar de novo"}</Button>}
        {p && <Link href={`/admin/produtos/${p.id}`} className={buttonClass("ghost", "sm")}>Abrir produto</Link>}
        {canSell && p?.active && !asking && <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setAsking(true)}>Tirar da loja</Button>}
      </div>
      {asking && p?.active && (
        <div className="animate-enter mt-3 flex flex-wrap items-center gap-2 text-sm text-neutral-700">
          <span className="w-full">O lojista deixa de ver. O lote continua publicado e os pedidos feitos continuam valendo.</span>
          <Button size="sm" variant="danger" disabled={pending} onClick={takeOff}>{pending ? "Tirando…" : "Tirar da loja"}</Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>Cancelar</Button>
        </div>
      )}
      {open && (
        <Sheet title={p?.active ? "Mudar preço ou texto" : "Colocar na loja"} subtitle={`${formatQty(lot.quantity, lot.unit)} · fornecedor pede ${formatBRL(lot.cost)}`} onClose={() => !pending && setOpen(false)}>
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); send(new FormData(e.currentTarget)); }}>
            {state.error && <Alert tone="error">{state.error}</Alert>}
            <input type="hidden" name="id" value={lot.id} />
            <Field label="Preço para o lojista (R$)" htmlFor="st-price" error={err.base_price} hint={`Por ${unitLabel(lot.unit)}.`}>
              <Input id="st-price" name="base_price" inputMode="decimal" autoComplete="off" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={Boolean(err.base_price)} />
            </Field>
            <Margin price={parseMoney(price)} cost={lot.cost} />
            <Field label="Nome na loja" htmlFor="st-name" error={err.name}><Input id="st-name" name="name" maxLength={200} defaultValue={p?.name ?? lot.title} aria-invalid={Boolean(err.name)} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Compra mínima" htmlFor="st-min" error={err.min_order_qty}><Input id="st-min" name="min_order_qty" inputMode="decimal" defaultValue={qty(p?.min ?? lot.min ?? 1)} aria-invalid={Boolean(err.min_order_qty)} /></Field>
              <Field label="Revenda sugerida" htmlFor="st-retail" error={err.suggested_retail_price}><Input id="st-retail" name="suggested_retail_price" inputMode="decimal" placeholder="Opcional" defaultValue={reais(p?.retail ?? null)} aria-invalid={Boolean(err.suggested_retail_price)} /></Field>
            </div>
            <Field label="Texto para o lojista" htmlFor="st-text" error={err.description} hint="Não coloque o nome do fornecedor."><textarea id="st-text" name="description" rows={4} maxLength={4000} defaultValue={(p ? p.description : lot.description) ?? ""} className={inputClass} /></Field>
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-neutral-50 p-4 text-sm">
              <input type="checkbox" name="accepts_offers" defaultChecked={p?.offers ?? true} className="mt-0.5 h-5 w-5 shrink-0 accent-accent-700" />
              <span><span className="block font-medium text-navy-950">Aceitar ofertas</span><span className="text-neutral-600">O lojista pode propor outro preço. Vocês decidem.</span></span>
            </label>
            {facts.length > 0 && <div className="rounded-2xl bg-neutral-50 p-4 text-sm"><p className="font-medium text-navy-950">O lojista também vai ver</p><ul className="mt-1 text-neutral-800">{facts.map(([k, v]) => <li key={k} className="break-words">{k}: {v}</li>)}</ul></div>}
            {offered.length > 0 ? (
              <fieldset>
                <legend className="text-sm font-medium text-neutral-800">Fotos que vão para a loja</legend>
                <p className="mt-0.5 text-sm text-neutral-600">Tire as que mostram o nome do fornecedor ou alguma nota.</p>
                <ul className="mt-2 grid grid-cols-4 gap-2">
                  {offered.map((f, i) => {
                    const on = picked.includes(f.id);
                    return (
                      <li key={f.id}>
                        <button type="button" aria-pressed={on} aria-label={`Foto ${i + 1}`} disabled={pending} onClick={() => setPicked(on ? picked.filter((x) => x !== f.id) : [...picked, f.id])}
                          className={cn("relative block aspect-square w-full overflow-hidden rounded-xl bg-neutral-100 ring-2 ring-offset-2 transition", on ? "ring-accent-700" : "opacity-45 ring-transparent")}>
                          <img src={f.url} alt="" decoding="async" className="h-full w-full object-cover" />
                          {on && <span aria-hidden className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-accent-700 text-white"><Check className="h-4 w-4" /></span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            ) : !p?.photos && <Alert tone="info">Este lote não tem foto. Produto com foto vende melhor: dá para enviar depois, na ficha do produto.</Alert>}
            <Button size="lg" className="w-full" disabled={pending}>{pending ? busy || "Salvando…" : p?.active ? "Salvar" : "Colocar na loja"}</Button>
          </form>
        </Sheet>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}
