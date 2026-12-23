import { cn } from "@/lib/utils/format";

/* Posição, tamanho, duração e atraso fixos: servidor e navegador desenham igual. */
const SQUARES = [
  [8, 14, 11, 0], [22, 8, 9, 4], [37, 18, 13, 7], [52, 10, 10, 2], [66, 22, 14, 5], [78, 12, 9.5, 1], [90, 16, 12, 8],
] as const;

/** Quadrados da logo subindo devagar ao fundo. O elemento de fora precisa ser "relative". */
export function FloatingSquares({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden", className)}>
      {SQUARES.map(([left, size, seconds, delay]) => (
        // A "coluna" tem a altura do espaço: subir 100% dela atravessa a área inteira.
        <span key={left} className="animate-float-up absolute inset-y-0" style={{ left: `${left}%`, animationDuration: `${seconds}s`, animationDelay: `-${delay}s` }}>
          <span className="animate-spin-slow absolute bottom-0 block rounded-[20%] bg-accent-500/25" style={{ width: size, height: size }} />
        </span>
      ))}
    </div>
  );
}
