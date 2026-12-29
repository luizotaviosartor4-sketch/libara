import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Badge, buttonClass, ButtonLink, Card, HeroArt, StoreScene } from "@/components/ui";
import { SearchBox } from "@/components/ui/search-box";
import { can, requireStaff } from "@/lib/auth/session";
import { searchTerm } from "@/lib/crm/leads";
import { SCRIPT_AUDIENCES, SCRIPT_KINDS, type ContactEntity, type Script, type ScriptAudience, type ScriptKind } from "@/lib/crm/scripts";
import { createClient } from "@/lib/supabase/server";
import { cn, formatDate, formatPhone } from "@/lib/utils/format";
import { NextContact } from "../aquisicao/badges";
import { Avatar } from "../clientes/parts";
import { WhatsAppButton } from "./button";
import { ArchiveButton, CopyButton, ScriptButton, ScriptNotices } from "./script-controls";

export const metadata: Metadata = { title: "WhatsApp" };

const PATH = "/admin/whatsapp", LIMIT = 30;
const WHO: Record<string, ScriptAudience> = { lojas: "buyer", clientes: "customer", fornecedores: "supplier" };
const PAGE: Record<ScriptAudience, { entity: ContactEntity; path: string }> = { buyer: { entity: "lead", path: "/admin/aquisicao" }, customer: { entity: "customer", path: "/admin/clientes" }, supplier: { entity: "supplier_lead", path: "/admin/captacao" } };
type Person = { id: string; name: string; phone: string; info: string; last?: string | null; next?: string | null };

export default async function WhatsAppPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("crm.read"), sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const scripts = one("aba") === "scripts", who = one("com") in WHO ? one("com") : "lojas", audience = WHO[who]!, q = one("q").slice(0, 80);
  const href = (tab: boolean, w = who) => `${PATH}?${new URLSearchParams({ ...(tab && { aba: "scripts" }), ...(w !== "lojas" && { com: w }) })}`;
  const pill = "grid h-10 place-items-center rounded-xl text-sm font-medium transition active:scale-95";
  return (
    <div className="space-y-5">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">WhatsApp</h1>
          <p className="mt-1.5 max-w-xl text-sm text-navy-100">{scripts ? "Os textos que a equipe usa em cada conversa." : "Escolha a pessoa, use o nosso script e abra a conversa com a mensagem pronta."}</p>
          <nav aria-label="Partes da tela" className="mt-5 grid max-w-md grid-cols-2 rounded-2xl bg-white/10 p-1">
            {([[false, "Conversar"], [true, "Nossos scripts"]] as const).map(([t, l]) => <Link key={l} href={href(t)} scroll={false} aria-current={t === scripts ? "page" : undefined} className={cn(pill, t === scripts ? "bg-accent-500 text-navy-950" : "text-white hover:bg-white/10")}>{l}</Link>)}
          </nav>
          <nav aria-label="Com quem" className="mt-3 flex max-w-md flex-wrap gap-2">
            {Object.entries(WHO).map(([w, a]) => <Link key={w} href={href(scripts, w)} scroll={false} aria-current={w === who ? "page" : undefined} className={cn("grid h-9 pointer-coarse:h-11 place-items-center rounded-full px-3.5 text-sm font-medium ring-1 ring-inset transition active:scale-95", w === who ? "bg-white text-navy-950 ring-white" : "text-white ring-white/25 hover:bg-white/10")}>{SCRIPT_AUDIENCES[a]}</Link>)}
          </nav>
          {!scripts && <div className="mt-4 max-w-md"><SearchBox path={PATH} params={who === "lojas" ? {} : { com: who }} q={q} label="Buscar pessoa" placeholder="Nome, cidade ou telefone" /></div>}
        </div>
      </section>
      <div key={`${scripts}-${who}`} className="animate-enter">{scripts ? <Scripts audience={audience} me={session.userId} manages={can(session, "crm.manage_goals")} writes={can(session, "crm.write")} /> : <People audience={audience} q={q} clear={href(false)} />}</div>
    </div>
  );
}

async function People({ audience, q, clear }: { audience: ScriptAudience; q: string; clear: string }) {
  const db = await createClient(), term = searchTerm(q), { entity, path } = PAGE[audience];
  const place = (r: { city: string | null; state: string | null }) => [r.city, r.state].filter(Boolean).join(" / ");
  let people: Person[], total: number;
  // Quem nunca foi chamado vem primeiro; depois, quem está há mais tempo sem contato.
  if (audience === "customer") {
    // Sinais com significado no filtro da API viram espaço.
    const text = q.replace(/[%,()*"\\_:]/g, " ").trim(), digits = q.replace(/\D/g, "");
    let list = db.from("customers").select("id, legal_name, trade_name, contact_name, phone", { count: "exact" }).eq("status", "approved").not("phone", "is", null);
    if (text) list = list.or([...["legal_name", "trade_name", "contact_name"].map((c) => `${c}.ilike.%${text}%`), ...(digits.length >= 4 ? [`phone.ilike.%${digits}%`] : [])].join(","));
    const { data, count, error } = await list.order("legal_name").order("id").limit(LIMIT);
    if (error) throw new Error(error.message);
    people = data.map((c) => ({ id: c.id, name: c.trade_name || c.legal_name, phone: c.phone!, info: c.contact_name ?? "" })); total = count ?? 0;
  } else if (audience === "buyer") {
    let list = db.from("v_leads").select("id, company_name, contact_name, city, state, whatsapp, phone, last_contact_at, next_contact_at", { count: "exact" }).eq("status", "open").is("blocked_at", null).or("whatsapp.not.is.null,phone.not.is.null");
    if (term) list = list.like("search", `%${term}%`);
    const { data, count, error } = await list.order("last_contact_at", { ascending: true, nullsFirst: true }).order("id").limit(LIMIT);
    if (error) throw new Error(error.message);
    people = data.map((l) => ({ id: l.id!, name: l.company_name!, phone: (l.whatsapp ?? l.phone)!, info: [l.contact_name, place(l)].filter(Boolean).join(" · "), last: l.last_contact_at, next: l.next_contact_at })); total = count ?? 0;
  } else {
    let list = db.from("v_supplier_leads").select("id, company_name, contact_name, city, state, whatsapp, phone, last_contact_at, next_contact_at", { count: "exact" }).not("stage", "in", "(won,lost)").is("blocked_at", null).or("whatsapp.not.is.null,phone.not.is.null");
    if (term) list = list.like("search", `%${term}%`);
    const { data, count, error } = await list.order("last_contact_at", { ascending: true, nullsFirst: true }).order("id").limit(LIMIT);
    if (error) throw new Error(error.message);
    people = data.map((l) => ({ id: l.id!, name: l.company_name!, phone: (l.whatsapp ?? l.phone)!, info: [l.contact_name, place(l)].filter(Boolean).join(" · "), last: l.last_contact_at, next: l.next_contact_at })); total = count ?? 0;
  }
  if (!people.length) return (
    <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
      <StoreScene className="mx-auto w-52" />
      <h2 className="mt-4 text-lg font-semibold text-navy-950">{q ? "Ninguém com essa busca" : "Ninguém com telefone para chamar"}</h2>
      <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{q ? "Tente outro nome, cidade ou telefone." : "Aparecem aqui os cadastros em aberto que têm WhatsApp ou telefone."}</p>
      <ButtonLink href={q ? clear : path} variant="outline" className="mt-5">{q ? "Limpar busca" : "Ver cadastros"}</ButtonLink>
    </Card>
  );
  return (
    <>
      <p className="mb-3 px-1 text-sm text-neutral-600">{total > LIMIT ? `Mostrando ${LIMIT} de ${total.toLocaleString("pt-BR")}. Use a busca para achar os outros.` : `${total.toLocaleString("pt-BR")} ${total === 1 ? "cadastro" : "cadastros"}.`}{audience !== "customer" && " Quem está há mais tempo sem contato vem primeiro."}</p>
      <ul className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
        {people.map((p) => (
          <li key={p.id} className="rounded-2xl border border-neutral-200/80 bg-white p-4 text-sm shadow-card">
            <div className="flex items-start gap-3.5">
              <Avatar name={p.name} />
              <div className="min-w-0 flex-1">
                <h2 className="break-words text-base font-semibold leading-snug text-navy-950"><Link href={`${path}/${p.id}`} className="hover:underline">{p.name}</Link></h2>
                <p className="break-words text-neutral-600">{[p.info, formatPhone(p.phone)].filter(Boolean).join(" · ")}</p>
                {p.last !== undefined && <p className="mt-1.5 text-xs text-neutral-600">{p.last ? `Último contato em ${formatDate(p.last)}` : <Badge tone="amber">Nunca chamado</Badge>}{p.next && <> · Próximo: <NextContact at={p.next} /></>}</p>}
              </div>
            </div>
            <WhatsAppButton entity={entity} id={p.id} name={p.name} label={`Conversar com ${p.name}`} className={buttonClass("outline", "md", "mt-3.5 w-full")}><MessageCircle aria-hidden className="h-[1.125rem] w-[1.125rem]" />Conversar</WhatsAppButton>
          </li>
        ))}
      </ul>
    </>
  );
}

async function Scripts({ audience, me, manages, writes }: { audience: ScriptAudience; me: string; manages: boolean; writes: boolean }) {
  const { data, error } = await (await createClient()).from("message_scripts").select("id, kind, audience, title, body, field, position, active, created_by").or(`audience.is.null,audience.eq.${audience}`).order("position").order("title").limit(500);
  if (error) throw new Error(error.message);
  const all = data as Script[], live = all.filter((s) => s.active), archived = all.filter((s) => !s.active);
  const taken = live.flatMap((s) => (s.kind === "question" && s.field ? [s.field] : [])), edits = (s: Script) => manages || (writes && s.kind === "library" && s.created_by === me);
  const row = (s: Script, i?: number) => (
    <li key={s.id} className="px-5 py-4">
      <h3 className="break-words font-medium text-navy-950">{i !== undefined && <span className="mr-2 inline-grid h-6 min-w-6 place-items-center rounded-md bg-navy-950 px-1 text-xs font-semibold tabular-nums text-white">{i + 1}</span>}{s.title}{s.kind === "library" && !s.audience && <span className="ml-2 inline-block"><Badge>Todos</Badge></span>}</h3>
      <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-neutral-700">{s.body}</p>
      <div className="-ml-3 mt-2 flex flex-wrap items-center gap-1">
        {s.active && <CopyButton text={s.body} title={s.title} />}
        {edits(s) && <><ArchiveButton id={s.id} title={s.title} active={s.active} />{s.active && <ScriptButton key={`${s.title}${s.body}${s.position}${s.field}`} script={s} kind={s.kind} audience={audience} position={s.position} taken={taken} />}</>}
      </div>
    </li>
  );
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <ScriptNotices />
      {(["main", "question", "library"] as ScriptKind[]).map((kind) => {
        const items = live.filter((s) => s.kind === kind), creates = manages || (writes && kind === "library");
        return (
          <Card key={kind} className={kind === "library" ? "lg:col-span-2" : undefined}>
            <div className="flex items-start justify-between gap-3 border-b border-neutral-100 px-5 py-4">
              <div className="min-w-0"><h2 className="font-semibold text-navy-950">{SCRIPT_KINDS[kind].label}</h2><p className="text-sm text-neutral-600">{SCRIPT_KINDS[kind].hint}</p></div>
              {creates && <div className="shrink-0"><ScriptButton kind={kind} audience={audience} position={Math.min(999, Math.max(0, ...items.map((s) => s.position)) + 1)} taken={taken} /></div>}
            </div>
            {items.length ? <ul className="divide-y divide-neutral-100">{items.map((s, i) => row(s, kind === "library" ? undefined : i))}</ul> : <p className="px-5 py-8 text-center text-sm text-neutral-600">Nada aqui ainda.</p>}
          </Card>
        );
      })}
      {archived.length > 0 && <details className="rounded-2xl border border-neutral-200 bg-white lg:col-span-2"><summary className="cursor-pointer px-5 py-4 text-sm font-medium text-neutral-800">Arquivados ({archived.length})</summary><ul className="divide-y divide-neutral-100 border-t border-neutral-100">{archived.map((s) => row(s))}</ul></details>}
    </div>
  );
}
