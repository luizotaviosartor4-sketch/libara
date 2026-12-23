import { Star } from "lucide-react";

/** Média das avaliações. Sem avaliação, diz isso em vez de mostrar zero. */
export function Score({ score, count }: { score: number | null; count: number }) {
  if (score === null || !count) return <span className="text-sm text-neutral-500">Sem avaliação</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm text-neutral-600">
      <Star aria-hidden className="h-4 w-4 fill-amber-400 text-amber-500" />
      <strong className="font-semibold tabular-nums text-navy-950">{Number(score).toLocaleString("pt-BR", { minimumFractionDigits: 1 })}</strong>
      <span className="sr-only">de 5,</span>({count} {count === 1 ? "avaliação" : "avaliações"})
    </span>
  );
}
