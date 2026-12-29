"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize2, X } from "lucide-react";
import { ProductPhoto } from "@/app/admin/produtos/parts";
import { prefersCalm } from "@/components/ui/use-slide";
import { photoUrl } from "@/lib/products";
import { cn } from "@/lib/utils/format";

const STRIP = "flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
const at = (el: HTMLElement) => Math.round(el.scrollLeft / el.clientWidth);

/** Fotos do produto: passa com o dedo, com os pontos ou pelas miniaturas. Um toque abre em tela cheia. */
export function Gallery({ name, images }: { name: string; images: string[] }) {
  const strip = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(0);
  const [open, setOpen] = useState(false);
  if (!images.length) return <ProductPhoto path={null} alt="" className="rounded-[1.75rem]" />;
  const go = (i: number, calm = prefersCalm()) => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: calm ? "instant" : "smooth" });
  const alt = (i: number) => (images.length > 1 ? `${name}, foto ${i + 1} de ${images.length}` : name);
  return (
    <div className="space-y-3">
      <div className="relative aspect-square overflow-hidden rounded-[1.75rem] border border-neutral-200/80 bg-white shadow-card">
        <div ref={strip} role="group" aria-label={`Fotos de ${name}`} onScroll={(e) => setNow(at(e.currentTarget))} className={STRIP}>
          {images.map((path, i) => (
            <button key={path} type="button" aria-label={`Ampliar ${alt(i)}`} onClick={() => setOpen(true)} className="h-full w-full shrink-0 cursor-zoom-in snap-center snap-always">
              <img src={photoUrl(path)} alt="" loading={i ? "lazy" : "eager"} decoding="async" draggable={false} className="h-full w-full object-contain" />
            </button>
          ))}
        </div>
        <span aria-hidden className="pointer-events-none absolute bottom-3 right-3 grid h-9 w-9 place-items-center rounded-full bg-navy-950/75 text-white"><Maximize2 className="h-4 w-4" /></span>
        {images.length > 1 && <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center gap-1.5">{images.map((p, i) => <span key={p} className={cn("h-1.5 rounded-full bg-navy-950 transition-all duration-300", i === now ? "w-5" : "w-1.5 opacity-30")} />)}</span>}
      </div>
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
          {images.map((path, i) => (
            <button key={path} type="button" aria-label={`Ver foto ${i + 1}`} aria-current={i === now || undefined} onClick={() => go(i)}
              className={cn("animate-pop h-16 w-16 shrink-0 overflow-hidden rounded-xl ring-2 transition active:scale-95", i === now ? "ring-accent-600" : "opacity-70 ring-transparent hover:opacity-100")}>
              <img src={photoUrl(path, true)} alt="" draggable={false} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {open && <Viewer name={name} images={images} start={now} alt={alt} onClose={(i) => { setOpen(false); go(i, true); }} />}
    </div>
  );
}

/** Tela cheia: toque na foto aproxima onde o dedo está; toque de novo afasta. */
function Viewer({ name, images, start, alt, onClose }: { name: string; images: string[]; start: number; alt: (i: number) => string; onClose: (at: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(start);
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    strip.current!.scrollTo({ left: start * strip.current!.clientWidth, behavior: "instant" });
    return () => el.close();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir
  }, []);
  function toggle(e: React.MouseEvent<HTMLButtonElement>) {
    const box = e.currentTarget.parentElement!;
    const r = box.getBoundingClientRect();
    // Pelo teclado não há ponto: aproxima no meio.
    const [x, y] = e.detail ? [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] : [0.5, 0.5];
    setZoom(!zoom);
    if (!zoom) requestAnimationFrame(() => box.scrollTo({ left: x * (box.scrollWidth - box.clientWidth), top: y * (box.scrollHeight - box.clientHeight) }));
  }
  return (
    <dialog ref={ref} aria-label={`Fotos de ${name}`} onClose={() => onClose(now)} className="dialog-sheet m-0 h-dvh max-h-none w-screen max-w-none bg-navy-950 p-0 text-white">
      <div ref={strip} onScroll={(e) => { if (e.target === strip.current) setNow(at(strip.current)); }} className={cn(STRIP, zoom && "!overflow-x-hidden")}>
        {images.map((path, i) => {
          const big = zoom && i === now;
          return (
            <div key={path} className={cn("h-full w-full shrink-0 snap-center snap-always overscroll-contain", big ? "overflow-auto" : "overflow-hidden")}>
              <button type="button" aria-label={`${big ? "Afastar" : "Aproximar"} ${alt(i)}`} onClick={toggle} className={cn("block", big ? "h-[250%] w-[250%] cursor-zoom-out" : "h-full w-full cursor-zoom-in")}>
                <img src={photoUrl(path)} alt="" draggable={false} className="h-full w-full object-contain" />
              </button>
            </div>
          );
        })}
      </div>
      <p aria-live="polite" className="pointer-events-none absolute left-5 top-[calc(1.35rem+env(safe-area-inset-top))] rounded-full bg-navy-950/80 px-3 py-1.5 text-sm font-medium tabular-nums empty:hidden">{images.length > 1 && `${now + 1} de ${images.length}`}</p>
      <button type="button" aria-label="Fechar fotos" onClick={() => ref.current?.close()} className="absolute right-3 top-[calc(0.75rem+env(safe-area-inset-top))] grid h-12 w-12 place-items-center rounded-full bg-navy-950/80 ring-1 ring-white/25 transition active:scale-90"><X aria-hidden className="h-5 w-5" /></button>
      {!zoom && <p aria-hidden className="pointer-events-none absolute inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] flex justify-center text-sm"><span className="rounded-full bg-navy-950/80 px-3.5 py-1.5">Toque na foto para aproximar</span></p>}
    </dialog>
  );
}
