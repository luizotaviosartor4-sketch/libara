import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, ButtonLink, buttonClass, Card } from "@/components/ui";
import { Fold } from "@/components/ui/fold";
import { SideBadge } from "@/components/ui/side";
import { PageHeader } from "@/components/ui/page-header";
import { can, requireStaff } from "@/lib/auth/session";
import { ACTIVITY_LABEL, whatsappUrl } from "@/lib/crm/leads";
import { needsPass } from "@/lib/crm/pipeline";
import { createClient } from "@/lib/supabase/server";
import { formatDocument } from "@/lib/validation/documents";
import { formatBRL, formatDate, formatDateTime, formatPhone } from "@/lib/utils/format";
import { NextContact, RatingBadge, StageBadge } from "../badges";
import { ProposalsCard } from "../../negociacoes/parts";
import { loadTasks } from "../../equipe/task-data";
import { Tasks } from "../../equipe/tasks";
import { BuyerCard } from "../../lotes/buyer-card";
import { handoffEvent, Timeline, type TimelineEvent } from "../timeline";
import { HandoffButton, type HandoffMode } from "../../funil/handoff";
import { WhatsAppButton } from "../../whatsapp/button";
import { OriginCard } from "../origin";
import { SwitchSideCard } from "../side-switch";
import { ActivityForm, StageForm } from "./panels";

export const metadata: Metadata = { title: "Lead" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("crm.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: lead, error } = await supabase.from("v_leads").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!lead) notFound();
  const writes = can(session, "crm.write");
  const sells = can(session, "sales.write");
  const converts = lead.status === "open" && writes && can(session, "customers.write");

  const [activities, history, handoffs, stages, team, closers, { tasks }, twin] = await Promise.all([
    supabase.from("crm_activities").select("id, type, description, occurred_at, next_action_at, user_id")
      .eq("lead_id", id).order("occurred_at", { ascending: false }).limit(100),
    lead.opportunity_id
      ? supabase.from("opportunity_stage_history").select("id, from_stage_id, to_stage_id, changed_by, created_at")
          .eq("opportunity_id", lead.opportunity_id).order("created_at", { ascending: false }).limit(100)
      : { data: [], error: null },
    lead.opportunity_id
      ? supabase.from("opportunity_handoffs").select("id, kind, sdr_id, closer_id, note, created_by, created_at").eq("opportunity_id", lead.opportunity_id).order("id", { ascending: false }).limit(50)
      : { data: [], error: null },
    supabase.from("pipeline_stages").select("id, code, name, closing, is_won, is_lost").order("sort_order"),
    supabase.from("profiles").select("id, full_name, email, is_active").eq("kind", "staff").order("full_name"),
    supabase.rpc("closers"),
    loadTasks({ related: { type: "lead", id } }),
    supabase.from("v_both_sides").select("supplier_name").eq("lead_id", id).order("checked").order("supplier_lead_id").limit(1),
  ]);
  const failed = activities.error ?? history.error ?? handoffs.error ?? stages.error ?? team.error ?? closers.error ?? twin.error;
  if (failed) throw new Error(failed.message);

  const person = new Map(team.data!.map((p) => [p.id, p.full_name]));
  const stage = new Map(stages.data!.map((s) => [s.id, s.name]));
  const events: TimelineEvent[] = [
    ...activities.data!.map((a) => ({
      key: a.id, kind: a.type, at: a.occurred_at, who: person.get(a.user_id ?? "") || "Sistema",
      title: ACTIVITY_LABEL[a.type] ?? a.type, text: a.description, next: a.next_action_at,
    })),
    ...history.data!.filter((h) => !handoffs.data!.some((p) => p.created_at === h.created_at)).map((h) => ({
      key: `h${h.id}`, kind: "stage_change", at: h.created_at, who: person.get(h.changed_by ?? "") || "Sistema",
      title: h.from_stage_id ? `Etapa: ${stage.get(h.from_stage_id)} → ${stage.get(h.to_stage_id)}` : `Entrou no funil em “${stage.get(h.to_stage_id)}”`,
    })),
    ...handoffs.data!.map((h) => handoffEvent(h, person)),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const blocked = lead.blocked_at !== null;
  const wa = blocked ? null : whatsappUrl(lead.whatsapp ?? lead.phone);
  const call = blocked ? null : (lead.phone ?? lead.whatsapp);
  const currentStage = stages.data!.find((s) => s.code === lead.stage_code);
  // A loja muda de parte do funil com "Passar" e "Devolver"; o banco confere as mesmas regras.
  const deal = { closing: lead.closing === true, owner_id: lead.owner_id, owner_sells: closers.data!.some((c) => c.id === lead.owner_id) };
  const passed = deal.closing && lead.sdr_id !== null;
  const moves = writes && (sells || !deal.closing);
  const locked = needsPass(deal, sells) || passed;
  const active = lead.status === "open" && currentStage && !currentStage.is_won && !currentStage.is_lost;
  const handoff: HandoffMode | null = !active || !lead.opportunity_id || !moves ? null : passed ? "return" : deal.closing ? null : "pass";
  // Sugestão da passagem: depois do primeiro contato, ela vira o botão principal.
  const suggested = handoff === "pass" && lead.stage_code === "contacted" && needsPass(deal, sells);
  const facts: [string, React.ReactNode][] = [
    ["CNPJ", lead.document && formatDocument(lead.document)],
    ["Responsável pela compra", lead.contact_name],
    ["WhatsApp", lead.whatsapp && formatPhone(lead.whatsapp)],
    ["Telefone", lead.phone && formatPhone(lead.phone)],
    ["E-mail", lead.email],
    ["Cidade", [lead.city, lead.state].filter(Boolean).join(" / ")],
    ["Segmento", lead.segment_name],
    ["Produtos comercializados", lead.products_sold],
    ["Potencial de compra por mês", lead.purchase_potential === null ? null : formatBRL(lead.purchase_potential)],
    ...(passed ? [["SDR", lead.sdr_name], ["Closer", lead.owner_name]] as [string, React.ReactNode][] : [["Responsável", lead.owner_name]] as [string, React.ReactNode][]),
    ["Cadastrado em", formatDate(lead.created_at)],
    ["Observações", lead.notes],
  ];

  return (
    <div className="space-y-6">
      <Link href="/admin/aquisicao" className="back-link">Voltar para os leads</Link>
      <PageHeader title={lead.company_name ?? "Lead"}>
        <div className="-mt-3 mb-5 flex flex-wrap items-center gap-2">
          <SideBadge side="buyer" /><StageBadge code={lead.stage_code} name={lead.stage_name} />{lead.rating ? <RatingBadge rating={lead.rating} /> : <Badge>Sem classificação</Badge>}
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Abre o painel de scripts; quem envia a mensagem é a pessoa. */}
          {wa && <WhatsAppButton entity="lead" id={id} name={lead.company_name ?? "Loja"} className={buttonClass(suggested ? "outlineInverted" : "primary")}>WhatsApp</WhatsAppButton>}
          {call && <a href={`tel:+55${call}`} className={buttonClass("outlineInverted")}>Ligar</a>}
          {lead.opportunity_id && writes && <HandoffButton mode={handoff} variant={suggested ? "primary" : "outlineInverted"} opportunityId={lead.opportunity_id} name={lead.company_name ?? "Loja"} ownerId={lead.owner_id} sdr={lead.sdr_name} closers={closers.data!} />}
          {writes && <ButtonLink href={`/admin/aquisicao/${id}/editar`} variant="outlineInverted">Editar</ButtonLink>}
          {converts && <ButtonLink href={`/admin/aquisicao/${id}/converter`} variant="outlineInverted">Transformar em cliente</ButtonLink>}
        </div>
      </PageHeader>
      {lead.handoff_note && active && (
        <Card className="p-5">
          <h2 className="font-semibold text-navy-950">{passed ? "Resumo do SDR" : "Devolvida pelo closer"}</h2>
          <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-neutral-800">{lead.handoff_note}</p>
          {passed && <p className="mt-2 text-sm text-neutral-600">{[lead.sdr_name || "SDR", `passou para ${lead.owner_name || "o closer"}`].join(" ")}{lead.handed_at && ` em ${formatDateTime(lead.handed_at)}`}</p>}
        </Card>
      )}
      {blocked && <Alert tone="warning" title="Não contatar">Pedido em {formatDate(lead.blocked_at)}: {lead.blocked_reason}</Alert>}
      {lead.status === "converted" && (
        <Alert tone="success" title="Este lead já é cliente"><Link href={`/admin/clientes/${lead.converted_customer_id}`} className="font-medium underline">Abrir a ficha do cliente</Link></Alert>
      )}
      {lead.status === "discarded" && (
        <Alert tone="warning" title="Lead perdido">Motivo: {lead.discard_reason}. Para retomar, mude a etapa do funil.</Alert>
      )}
      <Card className="grid grid-cols-2 gap-4 p-5 text-sm">
        <div><p className="text-neutral-600">Próximo contato</p><p><NextContact at={lead.next_contact_at} /></p></div>
        <div><p className="text-neutral-600">Último contato</p><p>{lead.last_contact_at ? formatDateTime(lead.last_contact_at) : "Nenhum registrado"}</p></div>
      </Card>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          {writes && <ActivityForm target={{ lead_id: id }} open={lead.status === "open"} blocked={blocked} />}
          {moves && lead.opportunity_id && currentStage && (
            <StageForm key={currentStage.id} opportunityId={lead.opportunity_id} current={currentStage.id} stages={stages.data!.filter((s) => s.is_lost || !locked || s.closing === deal.closing)} />
          )}
          <Fold title="Dados do lead" note={`${facts.filter(([, v]) => v).length} de ${facts.length} preenchidos`}>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {facts.map(([label, value]) => (
                <div key={label}><dt className="text-neutral-600">{label}</dt>
                  <dd className="whitespace-pre-line break-words text-neutral-900">{value || "Não informado"}</dd></div>
              ))}
            </dl>
          </Fold>
          {lead.status === "open" && can(session, "lots.read") && <BuyerCard target="lead" id={id} canEdit={writes} />}
          {sells && <ProposalsCard column="lead_id" id={id} newHref={lead.opportunity_id && lead.status !== "discarded" ? `/admin/negociacoes/nova?negociacao=${lead.opportunity_id}` : null} />}
          <Tasks compact tasks={tasks} me={session.userId} canManage={can(session, "tasks.manage")} related={{ type: "lead", id }}
            team={team.data!.filter((p) => p.is_active).map((p) => ({ id: p.id, name: p.full_name || String(p.email) }))} />
        </div>
        <div className="space-y-6">
          <Timeline events={events} />
          <OriginCard entity="lead" id={id} name={lead.company_name ?? "Loja"} data={lead} canEdit={writes} />
          {writes && lead.status !== "converted" && <SwitchSideCard entity="lead" id={id} name={lead.company_name ?? "Loja"} twin={twin.data![0]?.supplier_name ?? null} />}
        </div>
      </div>
    </div>
  );
}
