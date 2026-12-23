"use client";

import Link from "next/link";
import { startTransition, useEffect, useLayoutEffect, useMemo, useOptimistic, useRef, useState } from "react";
import { ArrowRight, ChevronDown, CircleX, Trophy, X } from "lucide-react";
import { Badge, Button, buttonClass, ButtonLink, Field, Input, RollingNumber } from "@/components/ui";
import { buildColumns, daysIn, nextStage, type Deal, type Move, type Stage } from "@/lib/crm/pipeline";
import { cn, formatBRL } from "@/lib/utils/format";
import { NextContact } from "../aquisicao/badges";
import { moveStageAction } from "../aquisicao/actions";

type Notice = { key: number; text: string; error?: boolean; deal?: Deal; to?: Stage };
type Props = {
  stages: Stage[]; deals: Deal[]; totals: Record<string, { count: number; value: number }>;
  limit: number; canWrite: boolean; canConvert: boolean;
};

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Celular: etapas empilhadas que abrem no toque. Computador: colunas, com arrastar e soltar. */
export function Board({ stages, deals, totals, limit, canWrite, canConvert }: Props) {
  const [moves, addMove] = useOptimistic<Move[], Move>([], (list, m) => [...list, m]);
  const columns = useMemo(() => buildColumns(stages, deals, totals, moves), [stages, deals, totals, moves]);
  const max = Math.max(1, ...columns.map((c) => c.count));

  const [open, setOpen] = useState<string | null>(() => (columns.find((c) => c.count) ?? columns[0])?.stage.id ?? null);
  const [choosing, setChoosing] = useState<{ deal: Deal; losing: boolean } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [party, setParty] = useState(0);
  const [over, setOver] = useState<string | null>(null);
  const dragged = useRef<Deal | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const capture = useSlide(root, moves);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.error ? 9000 : 7000);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (!party) return;
    const t = setTimeout(() => setParty(0), 1700);
    return () => clearTimeout(t);
  }, [party]);

  function move(deal: Deal, to: Stage, reason = "", undo = false) {
    if (to.id === deal.stage_id) return;
    if (to.is_lost && !reason) { setChoosing({ deal, losing: true }); return; }
    setChoosing(null);
    setNotice(null);
    capture();
    startTransition(async () => {
      addMove({ id: deal.id, to: to.id });
      const data = new FormData();
      data.set("opportunity_id", deal.id);
      data.set("stage_id", to.id);
      data.set("lost_reason", reason);
      const result = await moveStageAction({}, data).catch(() => ({ ok: false, error: "Sem conexão. A etapa não foi alterada.", fields: undefined }));
      startTransition(() => {
        if (!result.ok) {
          setNotice({ key: Date.now(), error: true, text: result.error ?? Object.values(result.fields ?? {})[0] ?? "Não foi possível mudar a etapa." });
        } else {
          setNotice({ key: Date.now(), text: undo ? `${deal.company_name} voltou para “${to.name}”` : to.is_won ? `Venda fechada com ${deal.company_name}!` : `${deal.company_name} foi para “${to.name}”`, to, deal: undo ? undefined : deal });
          if (to.is_won && !undo && !calm()) setParty(Date.now());
        }
      });
    });
  }

  function reveal(stage: Stage) {
    setOpen(stage.id);
    setNotice(null);
    requestAnimationFrame(() => document.getElementById(`etapa-${stage.id}`)?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start", inline: "center" }));
  }

  return (
    <div ref={root}>
      <div className="stagger-list grid grid-cols-1 gap-3 lg:-mx-2 lg:flex lg:items-start lg:overflow-x-auto lg:px-2 lg:pb-6">
        {columns.map(({ stage, deals: cards, count, value }) => {
          const expanded = open === stage.id;
          const next = nextStage(stages, stage.id);
          return (
            <section key={stage.id} id={`etapa-${stage.id}`} aria-label={stage.name}
              onDragOver={(e) => { if (dragged.current) { e.preventDefault(); setOver(stage.id); } }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
              onDrop={(e) => { e.preventDefault(); setOver(null); const d = dragged.current; dragged.current = null; if (d) move(d, stage); }}
              className={cn("scroll-mt-20 rounded-[var(--radius-card)] border bg-white shadow-card transition duration-200 lg:w-80 lg:shrink-0 lg:bg-neutral-100/70 lg:shadow-none",
                over === stage.id ? "border-accent-600 ring-4 ring-accent-500/25" : "border-neutral-200/80")}>
              <button type="button" aria-expanded={expanded} aria-controls={`cartoes-${stage.id}`} onClick={() => setOpen(expanded ? null : stage.id)}
                className="block w-full p-4 text-left lg:pointer-events-none">
                <span className="flex items-center gap-2">
                  {stage.is_won && <Trophy aria-hidden className="h-4 w-4 text-accent-700" />}
                  {stage.is_lost && <CircleX aria-hidden className="h-4 w-4 text-neutral-500" />}
                  <span className="min-w-0 flex-1 font-semibold text-navy-950">{stage.name}</span>
                  <span className="text-xl font-semibold tabular-nums text-navy-950"><RollingNumber value={count} /></span>
                  <ChevronDown aria-hidden className={cn("h-4 w-4 text-neutral-500 transition-transform duration-300 lg:hidden", expanded && "rotate-180")} />
                </span>
                {/* Barra: quantidade desta etapa em relação à maior. O número está escrito acima. */}
                <span aria-hidden className="mt-2.5 block h-2 overflow-hidden rounded-r bg-neutral-100 lg:bg-neutral-200/70">
                  <span className={cn("block h-full origin-left rounded-r transition-transform duration-700 ease-[var(--ease-spring)]", stage.is_lost ? "bg-neutral-400" : "bg-accent-600")}
                    style={{ transform: `scaleX(${count / max})` }} />
                </span>
                <span className="mt-2 block text-sm text-neutral-600">{value > 0 ? `${formatBRL(value)} por mês em potencial` : count ? "Potencial não informado" : "Nenhuma loja"}</span>
              </button>

              <div id={`cartoes-${stage.id}`} className={cn("px-3 pb-3 lg:block", !expanded && "hidden")}>
                <ul className={cn("grid grid-cols-1 gap-2.5", expanded && "max-lg:stagger-list")}>
                  {cards.map((d) => (
                    <li key={d.id} data-deal={d.id} draggable={canWrite}
                      onDragStart={(e) => { dragged.current = d; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", d.company_name); }}
                      onDragEnd={() => { dragged.current = null; setOver(null); }}
                      className={cn("rounded-2xl border border-neutral-200/80 bg-white p-3.5 shadow-sm transition-shadow hover:shadow-md", canWrite && "lg:cursor-grab lg:active:cursor-grabbing")}>
                      <DealCard deal={d} stage={stage} next={next} canWrite={canWrite} canConvert={canConvert}
                        saving={moves.some((m) => m.id === d.id)} onMove={(to) => move(d, to)} onChoose={() => setChoosing({ deal: d, losing: false })} />
                    </li>
                  ))}
                </ul>
                {!cards.length && <p className="rounded-2xl border border-dashed border-neutral-300 px-3 py-6 text-center text-sm text-neutral-600">{canWrite ? <><span className="lg:hidden">Nenhuma loja nesta etapa</span><span className="hidden lg:inline">Arraste uma loja para cá</span></> : "Nenhuma loja nesta etapa"}</p>}
                {count > limit && <p className="mt-3 px-1 text-center text-sm text-neutral-600">Mostrando {limit} de {count.toLocaleString("pt-BR")}. Use a busca para achar as demais.</p>}
              </div>
            </section>
          );
        })}
      </div>

      {choosing && <StageDialog key={choosing.deal.id + choosing.losing} {...choosing} stages={stages} onClose={() => setChoosing(null)} onPick={(to, reason) => move(choosing.deal, to, reason)} />}
      {party > 0 && <Burst key={party} />}

      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-5 z-40 flex justify-center">
        {notice && (
          <div key={notice.key} className={cn("animate-enter pointer-events-auto w-full max-w-md rounded-2xl p-4 text-white shadow-2xl", notice.error ? "bg-red-700" : "brand-surface")}>
            <div className="flex items-start gap-3">
              {!notice.error && <span aria-hidden className="animate-dot-drop mt-1 h-3.5 w-3.5 shrink-0 rounded-[22%] bg-accent-500" />}
              <p className="min-w-0 flex-1 break-words text-sm font-medium">{notice.text}</p>
              <button type="button" aria-label="Fechar aviso" onClick={() => setNotice(null)} className="-m-2 p-2"><X aria-hidden className="h-4 w-4" /></button>
            </div>
            {notice.deal && notice.to && (
              <div className="mt-3 flex flex-wrap gap-2">
                {notice.to.is_won && canConvert && notice.deal.lead_id && !notice.deal.customer_id &&
                  <ButtonLink size="sm" href={`/admin/aquisicao/${notice.deal.lead_id}/converter`}>Transformar em cliente</ButtonLink>}
                <Button size="sm" variant="outlineInverted" className="lg:hidden" onClick={() => reveal(notice.to!)}>Ver etapa</Button>
                <Button size="sm" variant="outlineInverted" onClick={() => {
                  const from = stages.find((s) => s.id === notice.deal!.stage_id)!;
                  move({ ...notice.deal!, stage_id: notice.to!.id }, from, notice.deal!.lost_reason ?? "", true);
                }}>Desfazer</Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function DealCard({ deal: d, stage, next, canWrite, canConvert, saving, onMove, onChoose }: {
  deal: Deal; stage: Stage; next: Stage | null; canWrite: boolean; canConvert: boolean; saving: boolean; onMove: (to: Stage) => void; onChoose: () => void;
}) {
  const place = [d.city, d.state].filter(Boolean).join(" / ");
  const closed = stage.is_won || stage.is_lost;
  return (
    <div className={cn("transition-opacity", saving && "opacity-60")}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {d.lead_id
            ? <Link href={`/admin/aquisicao/${d.lead_id}`} draggable={false} className="break-words font-semibold leading-snug text-navy-950 hover:underline">{d.company_name}</Link>
            : <p className="break-words font-semibold leading-snug text-navy-950">{d.company_name}</p>}
          {place && <p className="text-sm text-neutral-600">{place}</p>}
        </div>
        {d.rating && <Badge tone={d.rating === "A" ? "green" : d.rating === "B" ? "amber" : "neutral"}>Classe {d.rating}</Badge>}
      </div>
      <dl className="mt-2.5 space-y-1 text-sm">
        {d.estimated_value !== null && <Row label="Potencial">{formatBRL(d.estimated_value)}/mês</Row>}
        {!closed && !d.customer_id && <Row label="Contato"><NextContact at={d.next_contact_at} /></Row>}
        {d.owner_name && <Row label="Responsável">{d.owner_name}</Row>}
        {stage.is_lost && d.lost_reason && <Row label="Motivo">{d.lost_reason}</Row>}
      </dl>
      {/* O tempo é calculado no servidor e no navegador: a virada de um dia não é erro. */}
      <p suppressHydrationWarning className="mt-2 text-xs text-neutral-500">{daysIn(d.stage_changed_at)}</p>
      {d.customer_id
        ? <p className="mt-3"><Badge tone="green">Já é cliente</Badge></p>
        : stage.is_won && canConvert && d.lead_id &&
          <Link href={`/admin/aquisicao/${d.lead_id}/converter`} draggable={false} className={buttonClass("primary", "md", "mt-3 w-full")}>Transformar em cliente</Link>}
      {canWrite && (
        <div className="mt-3 flex gap-2">
          {next && (
            <Button className="min-w-0 flex-1" disabled={saving} onClick={() => onMove(next)} aria-label={`Avançar ${d.company_name} para ${next.name}`}>
              <span className="truncate">{next.is_won ? "Fechar venda" : next.name}</span><ArrowRight aria-hidden className="h-4 w-4 shrink-0" />
            </Button>
          )}
          <Button variant="outline" className={next ? "" : "flex-1"} disabled={saving} onClick={onChoose} aria-label={`Mudar etapa de ${d.company_name}`}>{next ? "Mudar" : "Mudar etapa"}</Button>
        </div>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex gap-2"><dt className="shrink-0 text-neutral-600">{label}</dt><dd className="min-w-0 flex-1 break-words text-right text-neutral-900">{children}</dd></div>;
}

function StageDialog({ deal, losing, stages, onClose, onPick }: {
  deal: Deal; losing: boolean; stages: Stage[]; onClose: () => void; onPick: (to: Stage, reason: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [asking, setAsking] = useState(losing);
  const [error, setError] = useState("");
  const lost = stages.find((s) => s.is_lost)!;
  useEffect(() => { const el = ref.current!; el.showModal(); return () => el.close(); }, []);

  return (
    <dialog ref={ref} aria-labelledby="mudar-etapa" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="dialog-sheet mx-auto mb-0 mt-auto w-full max-w-md rounded-t-3xl bg-white p-0 text-neutral-900 shadow-2xl backdrop:bg-navy-950/60 sm:mb-auto sm:rounded-3xl">
      <div className="p-5 pb-7">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 id="mudar-etapa" className="text-lg font-semibold text-navy-950">{asking ? "Por que a venda foi perdida?" : "Mudar etapa"}</h2>
            <p className="break-words text-sm text-neutral-600">{deal.company_name}</p>
          </div>
          <button type="button" aria-label="Fechar" onClick={onClose} className="-m-2 rounded-xl p-2 text-neutral-600 hover:bg-neutral-100"><X aria-hidden className="h-5 w-5" /></button>
        </div>
        {asking ? (
          <form className="animate-enter mt-4 space-y-4" noValidate onSubmit={(e) => {
            e.preventDefault();
            const reason = String(new FormData(e.currentTarget).get("reason") ?? "").trim();
            if (reason) onPick(lost, reason); else setError("Informe o motivo");
          }}>
            <Field label="Motivo da perda" htmlFor="reason" error={error}>
              <Input id="reason" name="reason" maxLength={300} autoFocus placeholder="Preço, sem interesse, comprou de outro…" aria-invalid={Boolean(error)} />
            </Field>
            <div className="flex gap-2">
              <Button variant="danger" className="flex-1">Marcar como perdida</Button>
              <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            </div>
          </form>
        ) : (
          <ul className="stagger-list mt-4 space-y-1.5">
            {stages.map((s) => {
              const here = s.id === deal.stage_id;
              return (
                <li key={s.id}>
                  <button type="button" disabled={here} onClick={() => (s.is_lost ? setAsking(true) : onPick(s, ""))}
                    className={cn("flex h-12 w-full items-center gap-3 rounded-2xl px-4 text-left font-medium transition active:scale-[0.98]", here ? "bg-navy-950 text-white" : "bg-neutral-100 text-neutral-900 hover:bg-accent-100")}>
                    <span aria-hidden className={cn("h-3 w-3 rounded-[22%]", here ? "bg-accent-500" : s.is_lost ? "bg-red-500" : s.is_won ? "bg-accent-600" : "bg-neutral-400")} />
                    <span className="flex-1">{s.name}</span>
                    {here && <span className="text-sm font-normal text-navy-100">Etapa atual</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </dialog>
  );
}

/** Comemoração da venda fechada: quadrados da marca saltando do centro. */
function Burst() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 grid place-items-center overflow-hidden">
      {Array.from({ length: 28 }, (_, i) => {
        const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.2;
        const far = 120 + ((i * 47) % 160);
        const size = 8 + ((i * 5) % 14);
        return (
          <span key={i} className={cn("animate-burst col-start-1 row-start-1 rounded-[22%]", i % 4 === 0 ? "bg-navy-950" : i % 4 === 1 ? "bg-accent-400" : "bg-accent-500")}
            style={{ width: size, height: size, animationDelay: `${(i % 5) * 25}ms`, "--x": `${Math.cos(angle) * far}px`, "--y": `${Math.sin(angle) * far * 1.25}px`, "--r": `${180 + ((i * 83) % 360)}deg` } as React.CSSProperties} />
        );
      })}
    </div>
  );
}

/** Desliza os cartões da posição antiga para a nova quando o quadro muda. */
function useSlide(root: React.RefObject<HTMLDivElement | null>, moves: Move[]) {
  const before = useRef<Map<string, DOMRect> | null>(null);
  useLayoutEffect(() => {
    const old = before.current;
    if (!old || !moves.length) return;
    before.current = null;
    root.current?.querySelectorAll<HTMLElement>("[data-deal]").forEach((el) => {
      const from = old.get(el.dataset.deal!);
      const to = el.getBoundingClientRect();
      if (!from?.width || !to.width) return; // estava ou ficou numa etapa fechada
      const [x, y] = [from.left - to.left, from.top - to.top];
      if (x || y) el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
    });
  }, [moves, root]);
  return () => {
    if (calm()) return;
    before.current = new Map([...(root.current?.querySelectorAll<HTMLElement>("[data-deal]") ?? [])].map((el) => [el.dataset.deal!, el.getBoundingClientRect()]));
  };
}
