import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, buttonClass, Card, HeroArt } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { ACTIVITY_LABEL, contactsFromHistory, whatsappUrl } from "@/lib/crm/leads";
import { formatPercent } from "@/lib/products";
import { createClient } from "@/lib/supabase/server";
import { formatDocument } from "@/lib/validation/documents";
import { CUSTOMER_STATUS_LABEL, CUSTOMER_TYPE_LABEL, formatBRL, formatCEP, formatDate, formatDateTime, formatPhone } from "@/lib/utils/format";
import { ActivityForm } from "../../aquisicao/[id]/panels";
import { NextContact } from "../../aquisicao/badges";
import { handoffEvent, Timeline, type TimelineEvent } from "../../aquisicao/timeline";
import { ProposalsCard } from "../../negociacoes/parts";
import { OrdersCard } from "../../pedidos/parts";
import { loadTasks } from "../../equipe/task-data";
import { Tasks } from "../../equipe/tasks";
import { BuyerCard } from "../../lotes/buyer-card";
import { Avatar, ContactShortcuts } from "../parts";
import { StatusActions } from "../status-actions";
import { AccessCard } from "@/components/access-card";
import { createAccessAction, removeAccessAction, resetAccessAction } from "./access-actions";
import { Deals } from "./deals";
import { TierSelect } from "./tier";

export const metadata: Metadata = { title: "Cliente" };

const TONE = { pending: "amber", approved: "green", blocked: "neutral", rejected: "red" } as const;

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("customers.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const seesCrm = can(session, "crm.read");
  const writesCrm = can(session, "crm.write");
  const sells = can(session, "sales.write");
  const supabase = await createClient();

  const [customer, addresses, activities, deals, stages, team, logins, tiers, { tasks }] = await Promise.all([
    supabase.from("customers").select("*, tier:customer_tiers(name), segment:segments(name)").eq("id", id).maybeSingle(),
    supabase.from("customer_addresses").select("id, label, street, number, complement, district, city, state, zip_code").eq("customer_id", id).order("is_default_shipping", { ascending: false }),
    supabase.from("crm_activities").select("id, type, description, occurred_at, next_action_at, user_id").eq("customer_id", id).order("occurred_at", { ascending: false }).limit(100),
    supabase.from("opportunities").select("id, title, estimated_value, stage_id, owner_id, sdr_id, opportunity_handoffs(id, kind, sdr_id, closer_id, note, created_by, created_at), opportunity_stage_history(id, from_stage_id, to_stage_id, changed_by, created_at)").eq("customer_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("pipeline_stages").select("id, code, name, is_won, is_lost").order("sort_order"),
    supabase.from("profiles").select("id, full_name, email, is_active").eq("kind", "staff").order("full_name"),
    supabase.from("customer_users").select("user_id, profiles(full_name, email)").eq("customer_id", id).order("created_at"),
    supabase.from("customer_tiers").select("id, name, discount_percent").eq("active", true).order("sort_order"),
    loadTasks({ related: { type: "customer", id } }),
  ]);
  const failed = [customer, addresses, activities, deals, stages, team, logins, tiers].find((r) => r.error)?.error;
  if (failed) throw new Error(failed.message);
  const c = customer.data;
  if (!c) notFound();

  const name = c.trade_name || c.legal_name;
  const person = new Map(team.data!.map((p) => [p.id, p.full_name || String(p.email)]));
  const stage = new Map(stages.data!.map((s) => [s.id, s]));
  const { last, next } = contactsFromHistory(activities.data!);
  const events: TimelineEvent[] = [
    ...activities.data!.map((a) => ({
      key: a.id, kind: a.type, at: a.occurred_at, who: person.get(a.user_id ?? "") ?? "Sistema",
      title: ACTIVITY_LABEL[a.type] ?? a.type, text: a.description, next: a.next_action_at,
    })),
    ...deals.data!.flatMap((d) => d.opportunity_stage_history.filter((h) => !d.opportunity_handoffs.some((p) => p.created_at === h.created_at)).map((h) => ({
      key: `h${h.id}`, kind: "stage_change", at: h.created_at, who: person.get(h.changed_by ?? "") ?? "Sistema",
      title: h.from_stage_id ? `${stage.get(h.from_stage_id)?.name} → ${stage.get(h.to_stage_id)?.name}` : `Entrou no funil em “${stage.get(h.to_stage_id)?.name}”`,
      text: d.title === name ? undefined : d.title,
    }))),
    ...deals.data!.flatMap((d) => d.opportunity_handoffs.map((h) => handoffEvent(h, person))),
    ...(c.approved_at ? [{ key: "approved", kind: "approved", at: c.approved_at, who: person.get(c.approved_by ?? "") ?? "Sistema", title: "Cadastro aprovado" }] : []),
    { key: "created", kind: "created", at: c.created_at, title: "Cadastro criado" },
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const facts: [string, React.ReactNode][] = [
    ["Responsável", c.contact_name],
    ["Telefone", formatPhone(c.phone)],
    ["E-mail", String(c.email)],
    ["Razão social / nome", c.legal_name],
    [c.person_type === "PF" ? "CPF" : "CNPJ", formatDocument(c.document)],
    ["Inscrição estadual", c.state_registration],
    ["Segmento", c.segment ? String(c.segment.name) : c.business_segment],
    ["Potencial de compra por mês", c.monthly_volume_estimate === null ? null : formatBRL(c.monthly_volume_estimate)],
    ["Atendido por", person.get(c.assigned_seller_id ?? "")],
    ["Site", c.website],
    ...addresses.data!.map((a): [string, React.ReactNode] => [
      `Endereço: ${a.label}`, `${a.street}, ${a.number}${a.complement ? `, ${a.complement}` : ""}\n${a.district}, ${a.city} / ${a.state}\nCEP ${formatCEP(a.zip_code)}`,
    ]),
  ];

  return (
    <div className="space-y-5">
      <Link href={`/admin/clientes?status=${c.status}`} className="back-link">Voltar para os clientes</Link>
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <div className="flex items-start gap-4">
            <Avatar name={name} large side="buyer" />
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-2xl font-bold leading-tight sm:text-3xl">{name}</h1>
              <p className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone={TONE[c.status]}>{CUSTOMER_STATUS_LABEL[c.status]}</Badge>
                <Badge>{CUSTOMER_TYPE_LABEL[c.customer_type]}</Badge>
                {c.tier && <Badge tone="green">{c.tier.name}</Badge>}
              </p>
            </div>
          </div>
          <div className="mt-6 flex max-w-md gap-2"><ContactShortcuts contact={{ entity: "customer", id }} labels name={name} phone={c.phone} email={String(c.email)} /></div>
        </div>
      </section>

      {c.status_reason && <Alert tone="warning" title={CUSTOMER_STATUS_LABEL[c.status]}>Motivo: {c.status_reason}</Alert>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          {seesCrm && (
            <Card className="grid grid-cols-2 gap-4 p-5 text-sm">
              <div><p className="text-neutral-600">Próximo contato</p><p className="mt-0.5 font-medium"><NextContact at={next} /></p></div>
              <div><p className="text-neutral-600">Último contato</p><p className="mt-0.5 font-medium text-neutral-900">{last ? formatDateTime(last) : "Nenhum registrado"}</p></div>
            </Card>
          )}
          {writesCrm && <ActivityForm target={{ customer_id: id }} open />}
          {seesCrm && (
            <Deals customerId={id} name={name} canWrite={sells} stages={stages.data!.filter((s) => !s.is_lost)}
              deals={deals.data!.map((d) => ({ id: d.id, title: d.title, value: d.estimated_value, code: stage.get(d.stage_id)!.code, stage: stage.get(d.stage_id)!.name, people: d.sdr_id ? `SDR: ${person.get(d.sdr_id) ?? "sem nome"} · Closer: ${person.get(d.owner_id ?? "") ?? "sem responsável"}` : null }))} />
          )}
          {can(session, "lots.read") && <BuyerCard target="cliente" id={id} canEdit={writesCrm} />}
          {can(session, "orders.read") && <OrdersCard customerId={id} />}
          {sells && <ProposalsCard column="customer_id" id={id} newHref={c.status === "approved" || c.status === "pending" ? `/admin/negociacoes/nova?cliente=${id}` : null} />}
          <Tasks compact tasks={tasks} me={session.userId} canManage={can(session, "tasks.manage")} related={{ type: "customer", id }}
            team={team.data!.filter((p) => p.is_active).map((p) => ({ id: p.id, name: p.full_name || String(p.email) }))} />
          <Timeline events={events} />
        </div>
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold text-navy-950">Dados do cliente</h2>
              {can(session, "customers.write") && <Link href={`/admin/clientes/${id}/editar`} className={buttonClass("outline", "sm")}>Editar</Link>}
            </div>
            <dl className="mt-3 space-y-3 text-sm">
              {facts.map(([label, value]) => (
                <div key={label}><dt className="text-neutral-600">{label}</dt><dd className="whitespace-pre-line break-words text-neutral-900">{value || "Não informado"}</dd></div>
              ))}
              <div><dt className="text-neutral-600">Cadastrado em</dt><dd className="text-neutral-900">{formatDate(c.created_at)}</dd></div>
            </dl>
          </Card>
          {can(session, "pricing.write") && can(session, "customers.write") && (
            <TierSelect customerId={id} value={c.tier_id ?? ""} tiers={tiers.data!.map((t) => ({ id: t.id, label: t.discount_percent > 0 ? `${t.name}, ${formatPercent(t.discount_percent)} de desconto` : `${t.name}, preço de tabela` }))} />
          )}
          {can(session, "customers.write") && (
            <AccessCard side="store" owner={id} actions={{ create: createAccessAction, reset: resetAccessAction, remove: removeAccessAction }} open={c.status === "approved"} contact={c.contact_name} email={String(c.email)} whatsapp={whatsappUrl(c.phone)}
              people={logins.data!.map((l) => ({ id: l.user_id, name: l.profiles?.full_name ?? "", email: String(l.profiles?.email ?? "") }))} />
          )}
          {can(session, "customers.approve") && (
            <Card className="p-5">
              <h2 className="mb-3 font-semibold text-navy-950">Situação do cadastro</h2>
              <StatusActions key={c.status} customerId={id} status={c.status} name={name} />
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
