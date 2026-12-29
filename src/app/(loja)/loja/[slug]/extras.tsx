"use client";

import { useEffect, useRef, useState } from "react";
import { Share2 } from "lucide-react";
import { ProductPhoto } from "@/app/admin/produtos/parts";
import { CartControl } from "@/components/store/cart-control";
import { ABOVE_TABS } from "@/components/store/cart-bar";
import { Field, Input } from "@/components/ui";
import { Toast, type Notice } from "@/components/ui/toast";
import { formatPercent, unitLabel } from "@/lib/products";
import { firstQty, resale, type Buyable } from "@/lib/store";
import { cn, formatBRL } from "@/lib/utils/format";

/** Manda o endereço do produto pelo aplicativo que a pessoa escolher; sem isso, copia. */
export function ShareButton({ name }: { name: string }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  async function share() {
    const url = location.origin + location.pathname;
    if (navigator.share) return navigator.share({ title: name, text: name, url }).catch(() => {});
    const ok = await navigator.clipboard.writeText(url).then(() => true, () => false);
    setNotice({ key: Date.now(), text: ok ? "Link do produto copiado." : "Não deu para copiar. Copie o endereço do navegador.", error: !ok });
  }
  return (
    <>
      <button type="button" aria-label="Compartilhar produto" onClick={share} className="grid h-11 w-11 place-items-center rounded-full transition active:scale-90"><span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-white/90 text-navy-950 shadow-sm ring-1 ring-neutral-200/80"><Share2 className="h-[1.125rem] w-[1.125rem]" /></span></button>
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}

/** Compra sempre à mão: quando o botão principal sai da tela, esta barra aparece embaixo. */
export function BuyBar({ product, quantity, price, cover, children }: { product: Buyable; quantity: number; price: number; cover: string | null; children: React.ReactNode }) {
  const main = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setAway(!e!.isIntersecting), { rootMargin: "-56px 0px -88px 0px" });
    seen.observe(main.current!);
    return () => seen.disconnect();
  }, []);
  return (
    <>
      <div ref={main}>{children}</div>
      {away && (
        <div role="group" aria-label="Compra rápida" className={cn(ABOVE_TABS, "animate-enter flex items-center gap-3 rounded-2xl bg-white p-2.5 shadow-[0_14px_34px_-10px_rgb(0_0_0/0.45)] ring-1 ring-neutral-200")}>
          <ProductPhoto path={cover} alt="" className="w-11 shrink-0 rounded-xl" />
          <span className="min-w-0 flex-1"><span className="block truncate text-xs text-neutral-600">{product.name}</span><span className="block font-semibold tabular-nums leading-tight text-navy-950">{formatBRL(price)}</span></span>
          <div className="w-36 shrink-0"><CartControl product={product} quantity={quantity} /></div>
        </div>
      )}
    </>
  );
}

const readMoney = (t: string) => { const s = t.replace(/[^\d.,]/g, ""); return s ? Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s) : NaN; };
/** A conta que o lojista faz de cabeça: por quanto vende e quanto sobra. */
export function ResaleBox({ product, price, quantity, suggested }: { product: Buyable; price: number; quantity: number; suggested: number | null }) {
  const [text, setText] = useState(suggested ? String(suggested.toFixed(2)).replace(".", ",") : "");
  const n = quantity > 0 ? quantity : firstQty(product);
  const sale = readMoney(text);
  const r = Number.isFinite(sale) && sale > 0 ? resale(price, sale, n) : null;
  const loss = r !== null && r.unit < 0;
  return (
    <section aria-label="Conta da revenda" className="mt-5 rounded-[var(--radius-card)] border border-neutral-200/80 bg-white p-5 shadow-card">
      <h2 className="font-semibold text-navy-950">Quanto sobra na revenda</h2>
      <Field label={`Por quanto você vai vender (cada ${unitLabel(product.unit)})`} htmlFor="revenda" className="mt-3">
        <span className="relative block"><span aria-hidden className="absolute inset-y-0 left-3.5 grid place-items-center text-neutral-600">R$</span><Input id="revenda" inputMode="decimal" autoComplete="off" enterKeyHint="done" maxLength={12} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className="pl-11" /></span>
      </Field>
      <div aria-live="polite">
        {r && (
          <dl className="animate-enter mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-neutral-100 p-3"><dt className="text-xs text-neutral-600">{loss ? "Falta por unidade" : "Sobra por unidade"}</dt><dd className={cn("mt-0.5 text-lg font-semibold tabular-nums", loss ? "text-red-700" : "text-navy-950")}>{formatBRL(Math.abs(r.unit))}</dd>{!loss && <dd className="text-xs text-neutral-600">{formatPercent(r.percent)} da venda</dd>}</div>
            <div className={cn("rounded-xl p-3", loss ? "bg-red-50" : "bg-accent-100")}><dt className="text-xs text-neutral-700">{`${loss ? "Prejuízo" : "Sobra"} em ${String(n).replace(".", ",")} ${unitLabel(product.unit, n)}`}</dt><dd className={cn("mt-0.5 text-lg font-semibold tabular-nums", loss ? "text-red-700" : "text-navy-950")}>{formatBRL(Math.abs(r.total))}</dd></div>
          </dl>
        )}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-neutral-600">Antes de impostos, taxas e frete. É uma conta com o preço que você digitou, não uma promessa de venda.</p>
    </section>
  );
}
