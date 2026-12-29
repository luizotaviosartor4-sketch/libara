"use client";

import Link from "next/link";
import { startTransition, useEffect, useMemo, useOptimistic, useRef, useState } from "react";
import { ArrowRight, ChevronDown, CircleX, Handshake, Trophy, Undo2 } from "lucide-react";
import { Badge, Button, buttonClass, ButtonLink, Field, Input, RollingNumber } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice as BaseNotice } from "@/components/ui/toast";
import { prefersCalm, useSlide } from "@/components/ui/use-slide";
import { buildColumns, daysIn, needsPass, nextStage, wasPassed, type BoardStage as Stage, type Deal, type Move, type Phase } from "@/lib/crm/pipeline";
import { cn, formatBRL } from "@/lib/utils/format";
import { NextContact } from "../aquisicao/badges";
import { moveStageAction } from "../aquisicao/actions";
import { HandoffSheet, type Closer, type HandoffMode } from "./handoff";

type Notice = BaseNotice & { deal?: Deal; to?: Stage };
type Props = {
  stages: Stage[]; deals: Deal[]; totals: Record<string, { count: number; value: number }>;
  limit: number; filtered: boolean; start: Phase; closers: Closer[]; canWrite: boolean; sells: boolean; canConvert: boolean;
};
const PHASES = [{ id: "prospecting", name: "Prospecção", who: "SDR" }, { id: "closing", name: "Fechamento", who: "Closer" }] as const;

/** Celular: etapas empilhadas que abrem no toque. Computador: colunas, com arrastar e soltar. */
export function Board({ stages, deals, totals, limit, filtered, start, closers, canWrite, sells, canConvert }: Props) {
  const [moves, addMove] = useOptimistic<Move[], Move>([], (list, m) => [...list, m]);
  const columns = useMemo(() => buildColumns(stages, deals, totals, moves), [stages, deals, totals, moves]);
  // Em aberto; com filtro, tudo o que foi encontrado naquela parte.
  const total = (p: Phase) => columns.reduce((n, c) => (c.stage.phase === p && (filtered || (!c.stage.is_won && !c.stage.is_lost)) ? n + c.count : n), 0);
  const [chosen, setPhase] = useState<Phase>(start);
  const other = chosen === "closing" ? "prospecting" : "closing";
  const phase = filtered && !total(chosen) && total(other) ? other : chosen;
  const shown = columns.filter((c) => c.stage.phase === phase);
  const max = Math.max(1, ...shown.map((c) => c.count));

  const [open, setOpen] = useState<string | null>(() => first(columns, start));
  const [choosing, setChoosing] = useState<{ deal: Deal; losing: boolean } | null>(null);
  const [handing, setHanding] = useState<{ deal: Deal; mode: HandoffMode } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [target, setTarget] = useState<{ id: string } | null>(null);
  const [party, setParty] = useState(0);
  const [over, setOver] = useState<string | null>(null);
  const dragged = useRef<Deal | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const capture = useSlide(root, moves);

  // Vindo do Dashboard: abre a etapa indicada no endereço (#etapa-…).
  useEffect(() => {
    const stage = stages.find((s) => `#etapa-${s.id}` === location.hash);
    if (stage) reveal(stage);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir a tela
  }, []);
  // Só rola depois que a etapa aberta antes fechou: ela muda a altura da tela.
  useEffect(() => {
    if (!target) return;
    const frame = requestAnimationFrame(() => document.getElementById(`etapa-${target.id}`)?.scrollIntoView({ behavior: prefersCalm() ? "auto" : "smooth", block: "start", inline: "center" }));
    return () => cancelAnimationFrame(frame);
  }, [target]);
  useEffect(() => {
    if (!party) return;
    const t = setTimeout(() => setParty(0), 1700);
    return () => clearTimeout(t);
  }, [party]);

  function move(deal: Deal, to: Stage, reason = "", undo = false) {
    if (to.id === deal.stage_id) return;
    if (!sells && deal.closing) return;
    if (to.phase === "closing" && needsPass(deal, sells)) { setChoosing(null); setHanding({ deal, mode: "pass" }); return; }
    if (to.phase === "prospecting" && wasPassed(deal)) { setChoosing(null); setHanding({ deal, mode: "return" }); return; }
    if (to.is_lost && !reason) { setChoosing({ deal, losing: true }); return; }
    setChoosing(null);
    setNotice(null);
    capture();
    startTransition(async () => {
      addMove({ id: deal.id, to: to.id });
      const data = new FormData();
      data.set("opportunity_id", deal.id);
      data.set("stage_id", to.real);
      data.set("lost_reason", reason);
      const result = await moveStageAction({}, data).catch(() => ({ ok: false, error: "Sem conexão. A etapa não foi alterada.", fields: undefined }));
      startTransition(() => {
        if (!result.ok) {
          setNotice({ key: Date.now(), error: true, text: result.error ?? Object.values(result.fields ?? {})[0] ?? "Não foi possível mudar a etapa." });
        } else {
          setNotice({ key: Date.now(), text: undo ? `${deal.company_name} voltou para “${to.name}”` : to.is_won ? `Venda fechada com ${deal.company_name}!` : `${deal.company_name} foi para “${to.name}”`, to, deal: undo ? undefined : deal });
          if (to.is_won && !undo && !prefersCalm()) setParty(Date.now());
        }
      });
    });
  }

  function reveal(stage: Stage) {
    setPhase(stage.phase);
    setOpen(stage.id);
    setNotice(null);
    setTarget({ id: stage.id });
  }

  return (
    <div ref={root}>
      <div role="group" aria-label="Parte do funil" className="mb-4 grid max-w-xl grid-cols-2 gap-1.5 rounded-2xl bg-neutral-200/70 p-1.5">
        {PHASES.map((p) => {
          const on = p.id === phase, n = total(p.id);
          return (
            <button key={p.id} type="button" aria-pressed={on} onClick={() => { if (!on) { setPhase(p.id); setOpen(first(columns, p.id)); } }}
              className={cn("flex min-w-0 items-center gap-2 rounded-xl px-3 py-2.5 text-left transition duration-200 active:scale-[0.98]", on ? "bg-navy-950 text-white shadow-card" : "text-neutral-700 hover:bg-white/70")}>
              <span className="min-w-0 flex-1"><span className="block truncate text-[0.9375rem] font-semibold">{p.name}</span><span className={cn("block text-xs", on ? "text-navy-100" : "text-neutral-600")}>{p.who}</span></span>
              <span className={cn("text-xl font-semibold tabular-nums", on && "text-accent-500")}><RollingNumber value={n} /></span>
            </button>
          );
        })}
      </div>
      <div key={phase} className="stagger-list relative grid grid-cols-1 gap-3 lg:-mx-2 lg:flex lg:items-start lg:overflow-x-auto lg:px-2 lg:pb-6">
        {shown.map(({ stage, deals: cards, count, value }) => {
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
                    <li key={d.id} data-slide={d.id} draggable={canWrite && (sells || !d.closing)}
                      onDragStart={(e) => { dragged.current = d; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", d.company_name); }}
                      onDragEnd={() => { dragged.current = null; setOver(null); }}
                      className={cn("rounded-2xl border border-neutral-200/80 bg-white p-3.5 shadow-sm transition-shadow hover:shadow-md", canWrite && (sells || !d.closing) && "lg:cursor-grab lg:active:cursor-grabbing")}>
                      <DealCard deal={d} stage={stage} next={next} canWrite={canWrite && (sells || !d.closing)} mustPass={needsPass(d, sells)} canConvert={canConvert}
                        saving={moves.some((m) => m.id === d.id)} onMove={(to) => move(d, to)} onChoose={() => setChoosing({ deal: d, losing: false })} onPass={() => setHanding({ deal: d, mode: "pass" })} />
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

      {choosing && <StageDialog key={choosing.deal.id + choosing.losing} {...choosing} stages={stages} sells={sells} onHand={(mode) => { setHanding({ deal: choosing.deal, mode }); setChoosing(null); }} onClose={() => setChoosing(null)} onPick={(to, reason) => move(choosing.deal, to, reason)} />}
      {handing && <HandoffSheet key={handing.deal.id + handing.mode} mode={handing.mode} opportunityId={handing.deal.id} name={handing.deal.company_name} ownerId={handing.deal.owner_id} sdr={handing.deal.sdr_name} closers={closers}
        onClose={() => setHanding(null)} onDone={(text) => { setHanding(null); setNotice({ key: Date.now(), text }); }} />}
      {party > 0 && <Burst key={party} />}

      <Toast notice={notice} onClose={() => setNotice(null)}>
        {notice?.deal && notice.to && (
          <>
            {notice.to.is_won && canConvert && notice.deal.lead_id && !notice.deal.customer_id &&
              <ButtonLink size="sm" href={`/admin/aquisicao/${notice.deal.lead_id}/converter`}>Transformar em cliente</ButtonLink>}
            <Button size="sm" variant="outlineInverted" className={notice.to.phase === phase ? "lg:hidden" : ""} onClick={() => reveal(notice.to!)}>Ver etapa</Button>
            <Button size="sm" variant="outlineInverted" onClick={() => {
              const from = stages.find((s) => s.id === notice.deal!.stage_id)!;
              move({ ...notice.deal!, stage_id: notice.to!.id, closing: notice.to!.phase === "closing" }, from, notice.deal!.lost_reason ?? "", true);
            }}>Desfazer</Button>
          </>
        )}
      </Toast>
    </div>
  );
}

/** Etapa que já abre: a primeira com lojas naquela parte do funil. */
function first(columns: { stage: Stage; count: number }[], phase: Phase) {
  const own = columns.filter((c) => c.stage.phase === phase);
  return (own.find((c) => c.count) ?? own[0])?.stage.id ?? null;
}

function DealCard({ deal: d, stage, next, canWrite, mustPass, canConvert, saving, onMove, onChoose, onPass }: {
  deal: Deal; stage: Stage; next: Stage | null; canWrite: boolean; mustPass: boolean; onPass: () => void; canConvert: boolean; saving: boolean; onMove: (to: Stage) => void; onChoose: () => void;
}) {
  const place = [d.city, d.state].filter(Boolean).join(" / ");
  const href = d.customer_id ? `/admin/clientes/${d.customer_id}` : d.lead_id ? `/admin/aquisicao/${d.lead_id}` : null;
  const closed = stage.is_won || stage.is_lost;
  const passed = wasPassed(d);
  const passing = next?.phase === "closing" && mustPass;
  return (
    <div className={cn("transition-opacity", saving && "opacity-60")}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {href
            ? <Link href={href} draggable={false} className="break-words font-semibold leading-snug text-navy-950 hover:underline">{d.company_name}</Link>
            : <p className="break-words font-semibold leading-snug text-navy-950">{d.company_name}</p>}
          {!d.lead_id && <p className="break-words text-sm text-neutral-700">{d.title}</p>}
          {place && <p className="text-sm text-neutral-600">{place}</p>}
        </div>
        {d.rating && <Badge tone={d.rating === "A" ? "green" : d.rating === "B" ? "amber" : "neutral"}>Classe {d.rating}</Badge>}
      </div>
      <dl className="mt-2.5 space-y-1 text-sm">
        {d.estimated_value !== null && <Row label="Potencial">{formatBRL(d.estimated_value)}/mês</Row>}
        {!closed && !d.customer_id && <Row label="Contato"><NextContact at={d.next_contact_at} /></Row>}
        {passed && <Row label="SDR">{d.sdr_name}</Row>}
        {d.owner_name && <Row label={passed ? "Closer" : "Responsável"}>{d.owner_name}</Row>}
        {stage.is_lost && d.lost_reason && <Row label="Motivo">{d.lost_reason}</Row>}
      </dl>
      {d.handoff_note && !closed && (
        <p className="mt-2.5 line-clamp-4 whitespace-pre-line break-words rounded-xl bg-neutral-100 px-3 py-2 text-sm text-neutral-800"><span className="font-medium text-navy-950">{passed ? "Resumo" : "Devolvida"}: </span>{d.handoff_note}</p>
      )}
      {/* O tempo é calculado no servidor e no navegador: a virada de um dia não é erro. */}
      <p suppressHydrationWarning className="mt-2 text-xs text-neutral-500">{daysIn(d.stage_changed_at)}</p>
      {d.customer_id
        ? <p className="mt-3"><Badge tone="green">Já é cliente</Badge></p>
        : stage.is_won && canConvert && d.lead_id &&
          <Link href={`/admin/aquisicao/${d.lead_id}/converter`} draggable={false} className={buttonClass("primary", "md", "mt-3 w-full")}>Transformar em cliente</Link>}
      {canWrite && (
        <div className="mt-3 flex gap-2">
          {passing ? (
            <Button className="min-w-0 flex-1" disabled={saving} onClick={onPass} aria-label={`Passar ${d.company_name} para o closer`}>
              <Handshake aria-hidden className="h-4 w-4 shrink-0" /><span className="truncate">Passar para o closer</span>
            </Button>
          ) : next && (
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

function StageDialog({ deal, losing, stages, sells, onHand, onClose, onPick }: {
  deal: Deal; losing: boolean; stages: Stage[]; sells: boolean; onHand: (mode: HandoffMode) => void; onClose: () => void; onPick: (to: Stage, reason: string) => void;
}) {
  const [asking, setAsking] = useState(losing);
  const [error, setError] = useState("");
  const own: Phase = deal.closing ? "closing" : "prospecting";
  const lost = stages.find((s) => s.is_lost && s.phase === own)!;
  const locked = needsPass(deal, sells) || wasPassed(deal);
  const options = [...stages.filter((s) => !s.is_lost && (!locked || s.phase === own)), lost];
  const closed = stages.find((s) => s.id === deal.stage_id);
  const hand = closed?.is_lost || closed?.is_won ? null : deal.closing ? (wasPassed(deal) ? "return" : null) : "pass";

  return (
    <Sheet title={asking ? "Por que a venda foi perdida?" : "Mudar etapa"} subtitle={deal.company_name} onClose={onClose}>
        {asking ? (
          <form className="animate-enter space-y-4" noValidate onSubmit={(e) => {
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
          <ul className="stagger-list space-y-1.5">
            {options.map((s) => {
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
            {hand && (
              <li>
                <button type="button" onClick={() => onHand(hand)} className={cn("flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 text-left font-semibold text-navy-950 transition active:scale-[0.98]", hand === "pass" ? "bg-accent-500 hover:bg-accent-400" : "border border-neutral-300 hover:bg-neutral-100")}>
                  {hand === "pass" ? <Handshake aria-hidden className="h-4 w-4" /> : <Undo2 aria-hidden className="h-4 w-4" />}{hand === "pass" ? "Passar para o closer" : "Devolver para o SDR"}
                </button>
              </li>
            )}
          </ul>
        )}
    </Sheet>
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
