import Link from "next/link";
import { ArrowRight, Check, CircleHelp, Minus, type LucideIcon } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import type { Match } from "@/lib/match/match";
import { BANDS, FACTORS, type Score } from "@/lib/match/score";
import { cn } from "@/lib/utils/format";

/** Nota em anel. Sem nota, mostra um traço: nunca zero. */
export function Dial({ value, size = 64, label }: { value: number | null; size?: number; label: string }) {
  const r = 26, around = 2 * Math.PI * r;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" aria-hidden className="absolute inset-0 -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-neutral-200" />
        {value !== null && value > 0 && <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(value / 100) * around} ${around}`} className="stroke-accent-500" />}
      </svg>
      <span className="relative text-lg font-semibold tabular-nums text-navy-950"><span className="sr-only">{label}: </span>{value ?? <><span aria-hidden>–</span><span className="sr-only">sem nota</span></>}</span>
    </span>
  );
}

export function ScoreBadge({ score }: { score: Score }) {
  if (score.score === null) return null;
  const band = BANDS[score.band!];
  return <Badge tone={band.tone}>Nota {score.score} · {band.label}</Badge>;
}

export function ScoreCard({ score }: { score: Score }) {
  const band = score.band && BANDS[score.band];
  return (
    <Card className="p-5">
      <h2 className="font-semibold text-navy-950">Nota da oportunidade</h2>
      <div className="mt-3 flex items-center gap-4">
        <Dial value={score.score} size={76} label="Nota de 0 a 100" />
        <div className="min-w-0">
          <p className="text-lg font-semibold text-navy-950">{band ? band.label : score.alerts.length ? "Impedido" : "Não avaliada"}</p>
          <p className="text-sm text-neutral-600">{score.alerts.length ? "Resolva o que está abaixo antes de dar nota." : score.score === null ? "Faltam dados para uma nota séria." : `Com ${score.coverage}% dos dados preenchidos.`}</p>
        </div>
      </div>
      {score.alerts.length > 0 && <ul className="mt-4 space-y-1 rounded-xl bg-red-50 p-3 text-sm text-red-900">{score.alerts.map((a) => <li key={a}>{a}</li>)}</ul>}
      <ul className="mt-4 space-y-3 border-t border-neutral-100 pt-4 text-sm">
        {score.factors.filter((f) => f.weight > 0).map((f) => (
          <li key={f.factor}>
            <p className="flex items-baseline justify-between gap-3"><span className="font-medium text-neutral-900">{FACTORS[f.factor].label}</span><span className="shrink-0 tabular-nums text-neutral-900">{f.value === null ? "sem dado" : Math.round(f.value)}</span></p>
            <span aria-hidden className={cn("mt-1 block h-1.5 overflow-hidden rounded-full", f.value === null ? "border border-dashed border-neutral-300" : "bg-neutral-200")}>
              {f.value !== null && <span className="block h-full rounded-full bg-accent-500" style={{ width: `${f.value}%` }} />}
            </span>
            <p className="mt-1 text-xs leading-relaxed text-neutral-600">{f.why}. Peso {f.weight}.</p>
          </li>
        ))}
      </ul>
      {score.cautions.length > 0 && <ul className="mt-4 space-y-1 rounded-xl bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-800">{score.cautions.map((c) => <li key={c}>{c}</li>)}</ul>}
      <p className="mt-4 text-xs leading-relaxed text-neutral-600">Regra interna da LIBARA, ainda em teste. Ajuda a escolher por onde começar, não prevê venda nem lucro.</p>
    </Card>
  );
}

const Why = ({ icon: Icon, title, items, tone }: { icon: LucideIcon; title: string; items: string[]; tone: string }) => items.length > 0 && (
  <div>
    <p className="font-medium text-neutral-900">{title}</p>
    <ul className="mt-1 space-y-1">{items.map((t) => <li key={t} className="flex gap-2 text-neutral-800"><Icon aria-hidden className={cn("mt-0.5 h-4 w-4 shrink-0", tone)} /><span className="min-w-0 break-words">{t}</span></li>)}</ul>
  </div>
);

/** Uma combinação: nota, resumo e, ao abrir, o porquê. */
export function MatchItem({ title, note, href, link, badge, match }: { title: string; note: string; href: string; link: string; badge?: React.ReactNode; match: Match }) {
  const first = match.good.at(-1) && match.good.length > 1 ? `${match.good.length} pontos a favor` : match.good[0];
  return (
    <li className="py-4">
      <div className="flex items-start gap-3">
        <Dial value={match.fit} size={52} label="Aderência" />
        <div className="min-w-0 flex-1">
          <Link href={href} className="break-words font-medium text-navy-950 hover:underline">{title}</Link>
          <p className="break-words text-sm text-neutral-600">{note}</p>
          {badge && <p className="mt-1 flex flex-wrap gap-1.5">{badge}</p>}
          <details className="group mt-1 text-sm">
            <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-neutral-700 hover:text-navy-950">
              {match.blocked.length ? match.blocked[0] : [first, match.hard.length && `${match.hard.length} contra`, match.check.length && `${match.check.length} a confirmar`].filter(Boolean).join(", ") || "Sem dados para comparar"}
              <ArrowRight aria-hidden className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-90" />
            </summary>
            <div className="mt-2 space-y-3 rounded-xl bg-neutral-50 p-3">
              <Why icon={Minus} title="Impede o negócio" items={match.blocked} tone="text-red-700" />
              <Why icon={Check} title="Por que combina" items={match.good} tone="text-emerald-700" />
              <Why icon={Minus} title="Dificulta" items={match.hard} tone="text-amber-700" />
              <Why icon={CircleHelp} title="Falta confirmar" items={match.check} tone="text-neutral-600" />
              <Link href={href} className="inline-block font-medium text-accent-700 hover:underline">{link}</Link>
            </div>
          </details>
        </div>
      </div>
    </li>
  );
}
export const FIT_NOTE = "A aderência vai de 0 a 100 e mostra o quanto o lote bate com o que a loja procura. Não é chance de fechar a venda.";
