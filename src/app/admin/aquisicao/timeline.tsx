import { ArrowRightLeft, BadgeCheck, CalendarClock, Mail, MapPin, Handshake, MessageCircle, Phone, StickyNote, Undo2, UserPlus, Users, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui";
import { cn, formatDateTime } from "@/lib/utils/format";

export type TimelineEvent = { key: string; kind: string; at: string; who?: string; title: string; text?: string; next?: string | null };

const ICON: Record<string, LucideIcon> = {
  whatsapp: MessageCircle, call: Phone, visit: MapPin, meeting: Users, email: Mail, note: StickyNote,
  stage_change: ArrowRightLeft, created: UserPlus, approved: BadgeCheck, passed: Handshake, returned: Undo2,
};

/** Passagem para o closer ou devolução para o SDR. */
export function handoffEvent(h: { id: number; kind: string; sdr_id: string | null; closer_id: string | null; note: string; created_by: string | null; created_at: string }, person: Map<string, string>): TimelineEvent {
  const passed = h.kind === "passed", to = person.get((passed ? h.closer_id : h.sdr_id) ?? "");
  return { key: `p${h.id}`, kind: h.kind, at: h.created_at, who: person.get(h.created_by ?? "") || "Sistema", title: `${passed ? "Passou para o closer" : "Devolvida para o SDR"}${to ? `: ${to}` : ""}`, text: h.note };
}

/** Histórico do lead ou do cliente, do mais recente para o mais antigo. */
export function Timeline({ events }: { events: TimelineEvent[] }) {
  return (
    <Card className="p-5">
      <h2 className="font-semibold text-navy-950">Histórico</h2>
      {!events.length && <p className="mt-3 text-sm text-neutral-600">Os contatos registrados aparecem aqui.</p>}
      <ol className="stagger-list mt-4">
        {events.map((e, i) => {
          const Icon = ICON[e.kind] ?? StickyNote;
          const system = ["stage_change", "created", "approved"].includes(e.kind);
          return (
            <li key={e.key} className="relative flex gap-3.5 pb-5 last:pb-0">
              {i < events.length - 1 && <span aria-hidden className="absolute bottom-0 left-[1.0625rem] top-10 w-0.5 rounded-full bg-neutral-200" />}
              <span aria-hidden className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", system ? "bg-neutral-100 text-neutral-600" : "bg-accent-100 text-accent-700")}><Icon className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1 pt-1.5 text-sm">
                <p className="break-words font-medium text-neutral-900">{e.title}</p>
                {e.text && <p className="mt-0.5 whitespace-pre-line break-words text-neutral-700">{e.text}</p>}
                {e.next && <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-neutral-100 px-2 py-1 text-neutral-700"><CalendarClock aria-hidden className="h-3.5 w-3.5" />Próximo contato: {formatDateTime(e.next)}</p>}
                <p className="mt-1 text-xs text-neutral-500">{formatDateTime(e.at)}{e.who && ` · ${e.who}`}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
