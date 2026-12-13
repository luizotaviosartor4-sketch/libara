import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { DeleteButton } from "@/components/crm/forms";
import { History } from "@/components/crm/history";
import { DemoBadge, EmptyState, ErrorFromQuery, KeyValues, PageHeader, SectionTitle } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  ACTIVITY_TYPE, COMPANY_KIND, COMPANY_SIZE, CONDITION, DEAL_STAGE, DEMAND_STATUS, DIAG_CHANNEL, OFFER_STATUS,
  PRIORITY, PURCHASE_FREQUENCY, RELATIONSHIP, TASK_STATUS, formatNumber, label, stageTone,
} from "@/lib/crm/labels";
import { formatBRL, formatCEP, formatDate, formatDateTime, formatPhone } from "@/lib/utils/format";
import { formatDocument } from "@/lib/validation/documents";
import { rows } from "@/lib/crm/format";

export const metadata: Metadata = { title: "CRM — empresa" };

export default async function CompanyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ erro?: string }> }) {
  const session = await requireStaff("crm.read");
  const { id } = await params;
  const { erro } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();

  const [{ data: c }, contacts, diags, offers, demands, deals, acts, tasks] = await Promise.all([
    supabase.from("crm_companies").select("*, owner:crm_team_members(name, title), representative:crm_representatives(name)").eq("id", id).maybeSingle(),
    supabase.from("crm_contacts").select("*").eq("company_id", id).order("is_primary", { ascending: false }).order("name"),
    supabase.from("crm_diagnostics").select("*, by:crm_team_members(name)").eq("company_id", id).order("performed_at", { ascending: false }),
    supabase.from("crm_offers").select("id, title, category, quantity, unit, unit_price, total_value, is_stagnant, status, condition").eq("company_id", id).order("created_at", { ascending: false }),
    supabase.from("crm_demands").select("id, title, category, quantity, unit, max_unit_price, needed_by, status").eq("company_id", id).order("created_at", { ascending: false }),
    supabase.from("crm_deals").select("id, title, stage, value, buyer_company_id, seller_company_id").or(`buyer_company_id.eq.${id},seller_company_id.eq.${id}`).order("updated_at", { ascending: false }),
    supabase.from("crm_activities").select("id, type, description, outcome, occurred_at, next_action_at, author:profiles(full_name)").eq("company_id", id).order("occurred_at", { ascending: false }).limit(30),
    supabase.from("crm_tasks").select("id, title, status, priority, due_date, assignee:crm_team_members(name)").eq("company_id", id).in("status", ["todo", "doing"]).order("due_date"),
  ]);
  if (!c) notFound();

  const write = can(session, "crm.write");
  const isRetailer = c.kind !== "supplier";
  const isSupplier = c.kind !== "retailer";
  const diag = diags.data?.[0];
  const back = encodeURIComponent(`/admin/crm/empresas/${id}`);

  return (
    <div className="space-y-8">
      <ErrorFromQuery message={erro} />
      <PageHeader
        title={c.trade_name || c.legal_name}
        description={[label(COMPANY_KIND, c.kind), c.segment, c.city ? `${c.city}/${c.state ?? ""}` : null].filter(Boolean).join(" · ")}
        actions={<>
          <DemoBadge show={c.is_demo} />
          <Badge tone={c.relationship === "active" ? "green" : "blue"}>{label(RELATIONSHIP, c.relationship)}</Badge>
          {write && <ButtonLink href={`/admin/crm/editar/empresa/${id}`} size="sm" variant="outline">Editar</ButtonLink>}
          {write && <ButtonLink href={`/admin/crm/editar/atividade/novo?company_id=${id}&voltar=${back}`} size="sm">Registrar contato</ButtonLink>}
        </>}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <KeyValues items={[
            ["Razão social", c.legal_name],
            ["CNPJ/CPF", c.document ? formatDocument(c.document) : null],
            ["Porte", c.size ? label(COMPANY_SIZE, c.size) : null],
            ["Categorias", c.categories?.join(", ")],
            ["Canais de venda", c.sales_channels?.join(", ")],
            ["Telefone", c.phone ? formatPhone(c.phone) : null],
            ["E-mail", c.email],
            ["Site", c.website ? <a className="text-accent-700 underline" href={c.website} target="_blank" rel="noopener noreferrer">{c.website}</a> : null],
            ["Instagram", c.instagram],
            ["Endereço", [c.address, c.zip_code ? `CEP ${formatCEP(c.zip_code)}` : null, c.region].filter(Boolean).join(" · ")],
            ["Responsável", c.owner ? `${c.owner.name}${c.owner.title ? ` (${c.owner.title})` : ""}` : null],
            ["Representante", c.representative?.name],
            ["Origem", c.source],
            ["Etiquetas", c.tags?.join(", ")],
            ["Último contato", formatDateTime(c.last_contact_at)],
            ["Cadastrado em", formatDate(c.created_at)],
          ]} />
          {c.notes && <p className="mt-4 whitespace-pre-line border-t border-neutral-100 pt-4 text-sm text-neutral-700">{c.notes}</p>}
        </Card>
        <section className="space-y-3">
          <SectionTitle action={write && <Link className="text-sm text-accent-700 hover:underline" href={`/admin/crm/editar/contato/novo?company_id=${id}`}>Adicionar</Link>}>Contatos</SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {!contacts.data?.length && <p className="p-4 text-sm text-neutral-500">Nenhum contato cadastrado.</p>}
            {contacts.data?.map((p) => (
              <div key={p.id} className="flex items-start justify-between gap-2 p-4 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-navy-950">{p.name} {p.is_primary && <Badge tone="green">Principal</Badge>}</p>
                  <p className="text-xs text-neutral-500">{[p.role, p.email, p.phone && formatPhone(p.phone), p.whatsapp && `WhatsApp ${formatPhone(p.whatsapp)}`].filter(Boolean).join(" · ")}</p>
                </div>
                {write && <Link className="shrink-0 text-xs text-accent-700 hover:underline" href={`/admin/crm/editar/contato/${p.id}`}>Editar</Link>}
              </div>
            ))}
          </Card>
        </section>
      </div>

      {isRetailer && (
        <section className="space-y-3">
          <SectionTitle action={write && <ButtonLink size="sm" variant="outline" href={`/admin/crm/editar/diagnostico/novo?company_id=${id}`}>Novo diagnóstico</ButtonLink>}>
            Diagnóstico do lojista
          </SectionTitle>
          {!diag ? (
            <EmptyState title="Ainda sem diagnóstico">Registre o que o lojista precisa: dificuldades, categorias de interesse, volume de compra e estoque parado.</EmptyState>
          ) : (
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <span className="rounded-lg bg-navy-950 px-3 py-1.5 text-lg font-semibold tabular-nums text-white">{diag.potential_score}</span>
                <div className="text-sm">
                  <p className="font-medium text-navy-950">Potencial (0 a 100)</p>
                  <p className="text-xs text-neutral-500">Calculado da urgência, do interesse e do volume mensal informados. Feito em {formatDate(diag.performed_at)}{diag.by ? ` por ${diag.by.name}` : ""}{diag.channel ? ` · ${label(DIAG_CHANNEL, diag.channel)}` : ""}.</p>
                </div>
                {write && <Link className="ml-auto text-sm text-accent-700 hover:underline" href={`/admin/crm/editar/diagnostico/${diag.id}`}>Editar</Link>}
              </div>
              <KeyValues items={[
                ["Principais dificuldades", diag.main_challenges],
                ["Categorias de interesse", diag.categories_of_interest?.join(", ")],
                ["Fornecedores atuais", diag.current_suppliers],
                ["Frequência de compra", diag.purchase_frequency ? label(PURCHASE_FREQUENCY, diag.purchase_frequency) : null],
                ["Ticket médio", diag.avg_ticket !== null ? formatBRL(diag.avg_ticket) : null],
                ["Volume mensal", diag.monthly_purchase_volume !== null ? formatBRL(diag.monthly_purchase_volume) : null],
                ["Pagamento preferido", diag.payment_preference],
                ["Entrega", diag.delivery_needs],
                ["Estoque parado", diag.has_stagnant_stock === null ? null : diag.has_stagnant_stock ? `Sim${diag.stagnant_stock_notes ? `: ${diag.stagnant_stock_notes}` : ""}` : "Não"],
                ["Metas", diag.growth_goals],
                ["Quem decide", diag.decision_maker],
                ["Urgência / interesse", `${diag.urgency ?? "—"} / ${diag.interest_level ?? "—"} (de 5)`],
                ["Próximos passos", diag.next_steps],
              ]} />
              {(diags.data?.length ?? 0) > 1 && <p className="mt-4 text-xs text-neutral-500">Há {diags.data!.length - 1} diagnóstico(s) anterior(es) no histórico desta empresa.</p>}
            </Card>
          )}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <SectionTitle action={write && <Link className="text-sm text-accent-700 hover:underline" href={`/admin/crm/editar/mercadoria/novo?company_id=${id}`}>Adicionar</Link>}>
            Mercadorias que oferece {isSupplier ? "" : "(estoque parado)"}
          </SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {!offers.data?.length && <p className="p-4 text-sm text-neutral-500">Nenhuma mercadoria cadastrada.</p>}
            {offers.data?.map((o) => (
              <Link key={o.id} href={`/admin/crm/editar/mercadoria/${o.id}`} className="flex items-center justify-between gap-3 p-4 text-sm hover:bg-neutral-50">
                <div className="min-w-0">
                  <p className="truncate font-medium text-navy-950">{o.title} {o.is_stagnant && <Badge tone="amber">Parada</Badge>}</p>
                  <p className="text-xs text-neutral-500">{o.category} · {formatNumber(o.quantity)} {o.unit} × {formatBRL(o.unit_price)} · {label(CONDITION, o.condition)}</p>
                </div>
                <Badge tone={o.status === "available" ? "green" : "neutral"}>{label(OFFER_STATUS, o.status)}</Badge>
              </Link>
            ))}
          </Card>
        </section>
        <section className="space-y-3">
          <SectionTitle action={write && <Link className="text-sm text-accent-700 hover:underline" href={`/admin/crm/editar/procurado/novo?company_id=${id}`}>Adicionar</Link>}>Produtos que procura</SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {!demands.data?.length && <p className="p-4 text-sm text-neutral-500">Nenhuma procura cadastrada.</p>}
            {demands.data?.map((d) => (
              <Link key={d.id} href={`/admin/crm/editar/procurado/${d.id}`} className="flex items-center justify-between gap-3 p-4 text-sm hover:bg-neutral-50">
                <div className="min-w-0">
                  <p className="truncate font-medium text-navy-950">{d.title}</p>
                  <p className="text-xs text-neutral-500">{d.category} · {formatNumber(d.quantity)} {d.unit}{d.max_unit_price !== null ? ` · até ${formatBRL(d.max_unit_price)}` : ""}{d.needed_by ? ` · até ${formatDate(d.needed_by)}` : ""}</p>
                </div>
                <Badge tone={d.status === "open" ? "blue" : d.status === "fulfilled" ? "green" : "neutral"}>{label(DEMAND_STATUS, d.status)}</Badge>
              </Link>
            ))}
          </Card>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <SectionTitle action={write && <Link className="text-sm text-accent-700 hover:underline" href={`/admin/crm/editar/negocio/novo?${isRetailer ? "buyer" : "seller"}_company_id=${id}`}>Novo negócio</Link>}>Negócios</SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {!deals.data?.length && <p className="p-4 text-sm text-neutral-500">Nenhum negócio com esta empresa.</p>}
            {deals.data?.map((d) => (
              <Link key={d.id} href={`/admin/crm/pipeline/${d.id}`} className="flex items-center justify-between gap-3 p-4 text-sm hover:bg-neutral-50">
                <span className="min-w-0 truncate font-medium text-navy-950">{d.title} <span className="text-xs font-normal text-neutral-500">({d.buyer_company_id === id ? "comprador" : "vendedor"})</span></span>
                <span className="flex shrink-0 items-center gap-2"><span className="tabular-nums text-neutral-700">{formatBRL(d.value)}</span><Badge tone={stageTone(d.stage)}>{label(DEAL_STAGE, d.stage)}</Badge></span>
              </Link>
            ))}
          </Card>
        </section>
        <section className="space-y-3">
          <SectionTitle action={write && <Link className="text-sm text-accent-700 hover:underline" href={`/admin/crm/editar/tarefa/novo?company_id=${id}`}>Nova tarefa</Link>}>Tarefas abertas</SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {!tasks.data?.length && <p className="p-4 text-sm text-neutral-500">Nenhuma tarefa aberta.</p>}
            {rows(tasks.data).map((t: { id: string; title: string; status: string; priority: string; due_date: string | null; assignee: { name: string } | null }) => (
              <Link key={t.id} href={`/admin/crm/editar/tarefa/${t.id}`} className="flex items-center justify-between gap-3 p-4 text-sm hover:bg-neutral-50">
                <span className="min-w-0 truncate text-navy-950">{t.title}</span>
                <span className="shrink-0 text-xs text-neutral-500">{t.assignee?.name ?? "—"} · {formatDate(t.due_date)} · {label(PRIORITY, t.priority)} · {label(TASK_STATUS, t.status)}</span>
              </Link>
            ))}
          </Card>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <SectionTitle>Histórico de contatos</SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {!acts.data?.length && <p className="p-4 text-sm text-neutral-500">Nenhum contato registrado.</p>}
            {rows(acts.data).map((a: { id: string; type: string; description: string; outcome: string | null; occurred_at: string; next_action_at: string | null; author: { full_name: string } | null }) => (
              <div key={a.id} className="p-4 text-sm">
                <p className="text-xs text-neutral-500">{label(ACTIVITY_TYPE, a.type)} · {formatDateTime(a.occurred_at)}{a.author?.full_name ? ` · ${a.author.full_name}` : ""}</p>
                <p className="mt-1 whitespace-pre-line text-neutral-800">{a.description}</p>
                {a.outcome && <p className="mt-1 text-xs text-neutral-600">Resultado: {a.outcome}</p>}
                {a.next_action_at && <p className="mt-1 text-xs text-accent-700">Próximo contato: {formatDateTime(a.next_action_at)}</p>}
              </div>
            ))}
          </Card>
        </section>
        <section className="space-y-3">
          <SectionTitle>Histórico de alterações do cadastro</SectionTitle>
          <History table="crm_companies" id={id} />
          {can(session, "crm.admin") && (
            <div className="flex justify-end"><DeleteButton entity="empresa" id={id} back="/admin/crm/empresas" label="Excluir empresa" what="esta empresa e tudo ligado a ela (contatos, diagnósticos, mercadorias e procuras)" /></div>
          )}
        </section>
      </div>
    </div>
  );
}
