import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils/format";

/** Parte da tela que abre e fecha: o que não é do dia a dia fica a um toque, com um resumo à vista. */
export function Fold({ title, note, open, plain, className, children }: {
  title: string; note?: React.ReactNode; open?: boolean; /** o conteúdo já tem os próprios cartões */ plain?: boolean; className?: string; children: React.ReactNode;
}) {
  return (
    <details open={open} className={cn("group/fold", !plain && "rounded-[var(--radius-card)] border border-neutral-200/80 bg-white shadow-card", className)}>
      <summary className={cn("flex cursor-pointer list-none items-center gap-3 rounded-[var(--radius-card)] p-5 transition active:scale-[0.99] [&::-webkit-details-marker]:hidden", plain && "border border-neutral-200/80 bg-white shadow-card")}>
        <span className="min-w-0 flex-1">
          <span role="heading" aria-level={2} className="block font-semibold text-navy-950">{title}</span>
          {note && <span className="mt-0.5 block break-words text-sm text-neutral-600">{note}</span>}
        </span>
        <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-neutral-500 transition duration-300 group-open/fold:rotate-180" />
      </summary>
      <div className={cn("group-open/fold:animate-enter", plain ? "pt-5" : "px-5 pb-5")}>{children}</div>
    </details>
  );
}
