import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** Prateleira que desliza para o lado com o dedo e para certinho em cada produto. */
export function Shelf({ title, note, href, children }: { title: string; note?: string; href?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0"><h2 className="text-lg font-semibold text-navy-950">{title}</h2>{note && <p className="text-sm text-neutral-600">{note}</p>}</div>
        {href && <Link href={href} aria-label={`Ver todos: ${title}`} className="hit inline-flex shrink-0 items-center gap-1 text-sm font-medium text-accent-700 hover:underline">Ver todos<ArrowRight aria-hidden className="h-4 w-4" /></Link>}
      </div>
      <ul className="-mx-4 mt-3 flex snap-x snap-proximity scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 pb-3 [scrollbar-width:none] sm:-mx-8 sm:scroll-px-8 sm:px-8 [&::-webkit-scrollbar]:hidden [&>li]:h-auto [&>li]:w-[9.75rem] [&>li]:shrink-0 [&>li]:snap-start sm:[&>li]:w-56">{children}</ul>
    </section>
  );
}
