"use client";

import { useRef, useState } from "react";
import { ProductPhoto } from "@/app/admin/produtos/parts";
import { prefersCalm } from "@/components/ui/use-slide";
import { photoUrl } from "@/lib/products";
import { cn } from "@/lib/utils/format";

/** Fotos do produto: passa com o dedo ou pelas miniaturas. */
export function Gallery({ name, images }: { name: string; images: string[] }) {
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  if (!images.length) return <ProductPhoto path={null} alt="" className="rounded-[1.75rem]" />;
  return (
    <div className="space-y-3">
      <div className="relative aspect-square overflow-hidden rounded-[1.75rem] border border-neutral-200/80 bg-white shadow-card">
        <div ref={strip} tabIndex={0} role="group" aria-label={`Fotos de ${name}`} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {images.map((path, i) => <img key={path} src={photoUrl(path)} alt={images.length > 1 ? `${name}, foto ${i + 1} de ${images.length}` : name} loading={i ? "lazy" : "eager"} decoding="async" className="h-full w-full shrink-0 snap-center object-contain" />)}
        </div>
        {images.length > 1 && <span aria-hidden className="absolute bottom-3 right-3 rounded-full bg-navy-950/75 px-2.5 py-1 text-xs font-medium tabular-nums text-white">{at + 1} / {images.length}</span>}
      </div>
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
          {images.map((path, i) => (
            <button key={path} type="button" aria-label={`Ver foto ${i + 1}`} aria-current={i === at || undefined} onClick={() => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: prefersCalm() ? "instant" : "smooth" })}
              className={cn("animate-pop h-14 w-14 shrink-0 overflow-hidden rounded-xl ring-2 transition", i === at ? "ring-accent-600" : "opacity-70 ring-transparent hover:opacity-100")}>
              <img src={photoUrl(path, true)} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
