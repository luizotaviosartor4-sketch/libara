import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Handshake, Hourglass, ShieldCheck, Timer, type LucideIcon } from "lucide-react";
import { ButtonLink, Card, HeroArt, RollingNumber } from "@/components/ui";
import { DealScene } from "@/components/ui/deal-scene";
import { SearchBox } from "@/components/ui/search-box";
import { can, requireStaff } from "@/lib/auth/session";
import { searchTerm } from "@/lib/crm/leads";
import { formatPercent } from "@/lib/products";
import { SITUATIONS } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL } from "@/lib/utils/format";
import { Avatar } from "../clientes/parts";
import { FilterSelect } from "../funil/filter-select";
import { DealTabs, SituationBadge, whenText } from "./parts";

export const metadata: Metadata = { title: "Negociações" };

const PAGE_SIZE = 24;
const PATH = "/admin/negociacoes";
const FILTERS = Object.entries(SITUATIONS).map(([id, s]) => ({ id, name: s.label }));
type Summary = { total: number; open: number; open_value: number; pending: number; expired: number; expiring: number; accepted_month: number; accepted_value: number };

export default async function ProposalsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("sales.write");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = one("q").slice(0, 80);
  const situation = FILTERS.find((f) => f.id === one("situacao"))?.id ?? "";
  const owner = /^[0-9a-f-]{36}$/i.test(one("autor")) ? one("autor") : "";
  const page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1);
  const writes = can(session, "sales.write");
  const supabase = await createClient();
  let list = supabase.from("v_proposals").select("id, number, party_name, opportunity_title, situation, total, items_count, max_discount, discount, valid_until, closed_at, created_at, created_by", { count: "exact" });
  if (situation) list = list.eq("situation", situation);
  if (owner) list = list.eq("created_by", owner);
  for (const word of searchTerm(q).split("%").filter(Boolean).slice(0, 8)) list = list.like("search", `%${word}%`);
  const [{ data, count, error }, summary, team, waiting] = await Promise.all([
    list.order("created_at", { ascending: false }).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.rpc("proposals_summary"),
    supabase.from("profiles").select("id, full_name, email").eq("kind", "staff").order("full_name"),
    supabase.from("lot_offers").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  // PGRST103: página além do fim (ex.: link antigo). Mostra vazio em vez de erro.
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  const failed = summary.error ?? team.error ?? waiting.error;
  if (failed) throw new Error(failed.message);

  const s = summary.data as Summary;
  const items = data ?? [];
  const people = team.data!.map((t) => ({ id: t.id, name: t.full_name || String(t.email) }));
  const person = new Map(people.map((t) => [t.id, t.name]));
  const filtered = Boolean(q || situation || owner);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const filters = { ...(situation && { situacao: situation }), ...(owner && { autor: owner }) };
  const pageHref = (n: number) => `${PATH}?${new URLSearchParams({ ...filters, ...(q && { q }), pagina: String(n) })}`;
  const shown = count ?? 0;

  return (
    <div className="space-y-5">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Negociações</h1>
              <p className="mt-1.5 text-sm text-navy-100">{s.total ? `${shown.toLocaleString("pt-BR")} ${shown === 1 ? "proposta" : "propostas"}${filtered ? (shown === 1 ? " encontrada" : " encontradas") : ""}` : "Propostas com produtos, descontos e condições."}</p>
            </div>
            {writes && s.total > 0 && <ButtonLink href={`${PATH}/nova`}>Nova proposta</ButtonLink>}
          </div>
          <DealTabs on="proposals" offers={waiting.count ?? 0} />
          {s.total > 0 && (
            <div className="mt-5 grid max-w-3xl grid-cols-2 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <div className="col-span-2 lg:col-span-1"><SearchBox path={PATH} params={filters} q={q} label="Buscar proposta" placeholder="Cliente ou número" /></div>
              <FilterSelect path={PATH} name="situacao" label="Situação" all="Todas" value={situation} options={FILTERS} />
              <FilterSelect path={PATH} name="autor" label="Criada por" all="Todos" value={owner} options={people} />
            </div>
          )}
        </div>
      </section>

      {s.total > 0 && (
        <div className="lift stagger-list grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile icon={Hourglass} label="Aguardando resposta" value={s.open} note={s.open ? formatBRL(s.open_value) : undefined} filter="sent" current={situation} />
          <Tile icon={ShieldCheck} label="Aguardando aprovação" value={s.pending} filter="pending" current={situation} alert={s.pending > 0} />
          <Tile icon={Timer} label="Vencidas sem resposta" value={s.expired} note={s.expiring ? `${s.expiring} ${s.expiring === 1 ? "vence" : "vencem"} em até 2 dias` : undefined} filter="expired" current={situation} alert={s.expired > 0} />
          <Tile icon={Handshake} label="Aceitas neste mês" value={s.accepted_month} note={s.accepted_month ? formatBRL(s.accepted_value) : undefined} filter="accepted" current={situation} />
        </div>
      )}

      {!items.length ? (
        <Card key={`vazio-${filtered}`} className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <DealScene className="mx-auto w-56" />
          <div className="stagger-list">
            <h2 className="mt-4 text-lg font-semibold text-navy-950">{filtered || page > 1 ? "Nenhuma proposta com esses filtros" : "Monte a primeira proposta"}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{filtered || page > 1 ? "Mude a busca, a situação ou a pessoa." : "Escolha o cliente e os produtos. O sistema calcula os preços, e você envia pelo WhatsApp ou em PDF."}</p>
            {filtered || page > 1 ? <ButtonLink href={PATH} variant="outline" className="mt-5">Ver todas</ButtonLink> : writes && <ButtonLink href={`${PATH}/nova`} className="mt-5">Nova proposta</ButtonLink>}
          </div>
        </Card>
      ) : (
        <ul key={`${q}-${situation}-${owner}-${page}`} className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
          {items.map((p) => (
            <li key={p.id}>
              <Link href={`${PATH}/${p.id}`} className="group flex h-full items-start gap-4 rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]">
                <Avatar name={p.party_name ?? "?"} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2"><h2 className="line-clamp-2 min-w-0 break-words text-sm font-semibold leading-snug text-navy-950">{p.party_name}</h2><ArrowRight aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400 transition group-hover:translate-x-0.5" /></span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1"><span className="text-lg font-semibold tabular-nums tracking-tight text-navy-950">{formatBRL(p.total)}</span><SituationBadge value={p.situation} /></span>
                  <span className="mt-1 block text-xs text-neutral-600">{[p.number, `${p.items_count} ${p.items_count === 1 ? "produto" : "produtos"}`, p.discount! > 0 && `${formatPercent(p.discount!)} de desconto`].filter(Boolean).join(" · ")}</span>
                  <span className={cn("block text-xs", p.situation === "expired" ? "font-medium text-amber-800" : "text-neutral-600")}>{whenText(p)} · {person.get(p.created_by ?? "") ?? "Sistema"}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm text-neutral-600">
          {page > 1 && <ButtonLink href={pageHref(page - 1)} variant="outline" size="sm">Anterior</ButtonLink>}
          Página {page} de {pages}
          {page < pages && <ButtonLink href={pageHref(page + 1)} variant="outline" size="sm">Próxima</ButtonLink>}
        </nav>
      )}
    </div>
  );
}

function Tile({ icon: Icon, label, value, note, filter, current, alert }: { icon: LucideIcon; label: string; value: number; note?: string; filter: string; current: string; alert?: boolean }) {
  return (
    <Link href={`${PATH}?situacao=${filter}`} className="block h-full rounded-[var(--radius-card)]">
      <Card className={cn("group h-full p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.97]", current === filter && "ring-2 ring-accent-600")}>
        <span aria-hidden className={cn("grid h-9 w-9 place-items-center rounded-xl transition-transform duration-300 group-hover:-rotate-12", alert ? "bg-accent-500 text-navy-950" : "bg-neutral-100 text-neutral-700")}><Icon className="h-[1.125rem] w-[1.125rem]" /></span>
        <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-navy-950"><RollingNumber value={value} /></p>
        <p className="mt-0.5 text-sm text-neutral-600">{label}</p>
        {note && <p className="mt-0.5 text-xs font-medium tabular-nums text-navy-950">{note}</p>}
      </Card>
    </Link>
  );
}
