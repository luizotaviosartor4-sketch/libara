import { Badge } from "@/components/ui";
import { contactSituation, type LeadRating } from "@/lib/crm/leads";
import { formatDateTime } from "@/lib/utils/format";

export function RatingBadge({ rating }: { rating: string | null }) {
  if (!rating) return <span className="text-sm text-neutral-500">Sem classificação</span>;
  const tone = { A: "green", B: "amber", C: "neutral" } as const;
  return <Badge tone={tone[rating as LeadRating]}>Classe {rating}</Badge>;
}

export function StageBadge({ code, name }: { code: string | null; name: string | null }) {
  return <Badge tone={code === "lost" ? "red" : code === "won" ? "green" : "blue"}>{name ?? "Fora do funil"}</Badge>;
}

export function NextContact({ at }: { at: string | null }) {
  const situation = contactSituation(at);
  if (situation === "none") return <span className="text-neutral-500">Não agendado</span>;
  return (
    <span className={situation === "overdue" ? "font-medium text-red-700" : situation === "today" ? "font-medium text-amber-800" : "text-neutral-800"}>
      {formatDateTime(at)}{situation === "overdue" ? " (atrasado)" : situation === "today" ? " (hoje)" : ""}
    </span>
  );
}
