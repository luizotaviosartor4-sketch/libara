import { cn } from "@/lib/utils/format";

/** Comemoração curta ao fechar a venda ou enviar o pedido. Quem prefere menos movimento não vê. */
export function Confetti({ onEnd }: { onEnd?: () => void }) {
  return (
    <span aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden" onAnimationEnd={onEnd && ((e) => { if ((e.target as HTMLElement).dataset.last) onEnd(); })}>
      {Array.from({ length: 28 }, (_, i) => (
        <span key={i} data-last={i === 27 || undefined} className={cn("animate-confetti absolute -top-6 rounded-[22%]", i % 3 ? "bg-accent-500" : i % 2 ? "bg-navy-950" : "bg-accent-300")}
          style={{ left: `${(i * 37) % 100}%`, width: 8 + (i % 4) * 3, height: 8 + (i % 4) * 3, animationDelay: `${i * 28}ms`, animationDuration: `${1.6 + (i % 5) * 0.2}s` }} />
      ))}
    </span>
  );
}
