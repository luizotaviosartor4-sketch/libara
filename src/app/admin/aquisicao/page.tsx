import type { Metadata } from "next";
import Link from "next/link";
import { Button, ButtonLink, Card, Field, Input, RollingNumber, Select } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { can, requireStaff } from "@/lib/auth/session";
import { CONTACT_FILTERS, endOfToday, LEAD_RATINGS, searchTerm, type ContactFilter } from "@/lib/crm/leads";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatPhone } from "@/lib/utils/format";
import { UF } from "@/lib/validation/uf";
import { NextContact, RatingBadge, StageBadge } from "./badges";
import { leadOptions, type Option } from "./options";

export const metadata: Metadata = { title: "Aquisição de lojistas" };

const PAGE_SIZE = 25;
const FILTERS = ["q", "etapa", "classe", "segmento", "responsavel", "estado", "contato"] as const;
type Filters = Record<(typeof FILTERS)[number], string>;
const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const f = Object.fromEntries(FILTERS.map((k) => [k, one(k)])) as Filters;
  const page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1);
  const writes = can(session, "crm.write");
  const supabase = await createClient();
  const now = new Date().toISOString();
  const today = endOfToday().toISOString();

  let query = supabase.from("v_leads").select("*", { count: "exact" });
  // Sem etapa escolhida, mostra só os leads em aberto.
  if (!f.etapa) query = query.eq("status", "open");
  else if (f.etapa !== "todas") query = query.eq("stage_code", f.etapa);
  if (f.classe === "sem") query = query.is("rating", null);
  else if ((LEAD_RATINGS as readonly string[]).includes(f.classe)) query = query.eq("rating", f.classe as "A" | "B" | "C");
  if (isUuid(f.segmento)) query = query.eq("segment_id", f.segmento);
  if (f.responsavel === "sem") query = query.is("owner_id", null);
  else if (isUuid(f.responsavel)) query = query.eq("owner_id", f.responsavel);
  if (f.estado) query = query.eq("state", f.estado);
  if (f.contato === "overdue") query = query.lt("next_contact_at", now);
  if (f.contato === "today") query = query.lte("next_contact_at", today);
  if (f.contato === "none") query = query.is("next_contact_at", null);
  const term = searchTerm(f.q);
  if (term) query = query.like("search", `%${term}%`);

  const open = () => supabase.from("v_leads").select("id", { count: "exact", head: true }).eq("status", "open");
  const [list, options, stages, total, overdue, due, unset] = await Promise.all([
    query.order("next_contact_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).order("id")
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    leadOptions({ segment: f.segmento, owner: f.responsavel }),
    supabase.from("pipeline_stages").select("code, name").order("sort_order"),
    open(), open().lt("next_contact_at", now), open().gte("next_contact_at", now).lte("next_contact_at", today), open().is("next_contact_at", null),
  ]);
  // PGRST103: página além do fim (ex.: link antigo). Mostra vazio em vez de erro.
  if (list.error && list.error.code !== "PGRST103") throw new Error(list.error.message);
  const failed = stages.error ?? total.error ?? overdue.error ?? due.error ?? unset.error;
  if (failed) throw new Error(failed.message);

  const leads = list.data ?? [];
  const count = list.count ?? 0;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const filtered = FILTERS.some((k) => f[k]);
  const pageHref = (n: number) => `/admin/aquisicao?${new URLSearchParams([...FILTERS.filter((k) => f[k]).map((k): [string, string] => [k, f[k]]), ["pagina", String(n)]])}`;

  return (
    <div className="space-y-6">
      <PageHeader title="Aquisição de lojistas" description="Lojas em prospecção, com classificação e controle de contatos.">
        {writes && (
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/admin/aquisicao/importar" variant="outline">Importar planilha</ButtonLink>
            <ButtonLink href="/admin/aquisicao/novo">Novo lead</ButtonLink>
          </div>
        )}
      </PageHeader>

      <div className="stagger-list grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Leads em aberto" value={total.count!} href="/admin/aquisicao" />
        <Stat label="Contatos atrasados" value={overdue.count!} href="/admin/aquisicao?contato=overdue" alert />
        <Stat label="Ainda para hoje" value={due.count!} href="/admin/aquisicao?contato=today" />
        <Stat label="Sem próximo contato" value={unset.count!} href="/admin/aquisicao?contato=none" />
      </div>

      <Card className="p-4 sm:p-5">
        <form className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Buscar" htmlFor="q" className="sm:col-span-2">
            <Input id="q" name="q" key={f.q} defaultValue={f.q} placeholder="Loja, contato, telefone, cidade ou produto" />
          </Field>
          <Filter name="etapa" label="Etapa" value={f.etapa} empty="Em aberto"
            options={[{ id: "todas", name: "Todas" }, ...stages.data!.map((s) => ({ id: s.code, name: s.name }))]} />
          <Filter name="classe" label="Classificação" value={f.classe} empty="Todas"
            options={[...LEAD_RATINGS.map((r) => ({ id: r, name: `Classe ${r}` })), { id: "sem", name: "Sem classificação" }]} />
          <Filter name="segmento" label="Segmento" value={f.segmento} empty="Todos" options={options.segments} />
          <Filter name="responsavel" label="Responsável" value={f.responsavel} empty="Todos"
            options={[...options.team, { id: "sem", name: "Sem responsável" }]} />
          <Filter name="estado" label="Estado" value={f.estado} empty="Todos" options={UF.map((u) => ({ id: u, name: u }))} />
          <Filter name="contato" label="Próximo contato" value={f.contato} empty="Qualquer"
            options={(Object.keys(CONTACT_FILTERS) as ContactFilter[]).map((k) => ({ id: k, name: CONTACT_FILTERS[k] }))} />
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <Button variant="secondary">Filtrar</Button>
            {filtered && <ButtonLink href="/admin/aquisicao" variant="ghost">Limpar</ButtonLink>}
          </div>
        </form>
      </Card>

      {!leads.length ? (
        <Card className="p-10 text-center text-sm text-neutral-600">
          <p>{filtered || page > 1 ? "Nenhum lead encontrado com esses filtros." : "Nenhum lead em aberto."}</p>
          {!filtered && writes && <ButtonLink href="/admin/aquisicao/novo" className="mt-4">Cadastrar o primeiro lead</ButtonLink>}
          {!filtered && writes && <p className="mt-3">Já tem uma lista? <Link href="/admin/aquisicao/importar" className="font-medium text-accent-700 hover:underline">Importe da planilha</Link>.</p>}
        </Card>
      ) : (
        <Card>
          <ul className="stagger-list divide-y divide-neutral-100">
            {leads.map((l) => (
              <li key={l.id}>
                <Link href={`/admin/aquisicao/${l.id}`} className="grid gap-x-6 gap-y-2 px-4 py-4 text-sm hover:bg-neutral-50 sm:px-5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
                  <div className="min-w-0">
                    <p className="break-words font-medium text-neutral-900">{l.company_name}</p>
                    <p className="break-words text-neutral-600">
                      {[l.contact_name, l.whatsapp || l.phone ? formatPhone((l.whatsapp ?? l.phone)!) : null].filter(Boolean).join(" · ") || "Sem contato informado"}
                    </p>
                    <p className="break-words text-neutral-600">{[[l.city, l.state].filter(Boolean).join(" / "), l.segment_name].filter(Boolean).join(" · ")}</p>
                  </div>
                  <div className="space-y-1.5">
                    <p className="flex flex-wrap gap-1.5"><StageBadge code={l.stage_code} name={l.stage_name} /><RatingBadge rating={l.rating} /></p>
                    {l.purchase_potential !== null && <p className="text-neutral-700">{formatBRL(l.purchase_potential)} por mês</p>}
                  </div>
                  <div>
                    <p><span className="text-neutral-600">Próximo contato: </span><NextContact at={l.next_contact_at} /></p>
                    <p className="text-neutral-600">{l.owner_name ? `Responsável: ${l.owner_name}` : "Sem responsável"}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 px-4 py-3 text-sm text-neutral-600 sm:px-5">
            <span>{count} {count === 1 ? "lead" : "leads"}</span>
            {pages > 1 && (
              <span className="flex items-center gap-2">
                {page > 1 && <ButtonLink href={pageHref(page - 1)} variant="outline" size="sm">Anterior</ButtonLink>}
                Página {page} de {pages}
                {page < pages && <ButtonLink href={pageHref(page + 1)} variant="outline" size="sm">Próxima</ButtonLink>}
              </span>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

function Filter({ name, label, value, empty, options }: { name: string; label: string; value: string; empty: string; options: Option[] }) {
  return (
    <Field label={label} htmlFor={name}>
      <Select id={name} name={name} key={value} defaultValue={value}>
        <option value="">{empty}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </Select>
    </Field>
  );
}

function Stat({ label, value, href, alert }: { label: string; value: number; href: string; alert?: boolean }) {
  return (
    <Link href={href} className="block h-full rounded-[var(--radius-card)]">
      <Card className="h-full p-4 transition duration-200 hover:-translate-y-1 hover:shadow-lg active:scale-[0.97] sm:p-5">
        <p className="text-sm text-neutral-600">{label}</p>
        <p className={`mt-2 text-3xl font-semibold tabular-nums ${alert && value > 0 ? "text-red-700" : "text-navy-950"}`}><RollingNumber value={value} /></p>
      </Card>
    </Link>
  );
}
