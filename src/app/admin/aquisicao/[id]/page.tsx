import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, ButtonLink, buttonClass, Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { can, requireStaff } from "@/lib/auth/session";
import { ACTIVITY_LABEL, whatsappUrl } from "@/lib/crm/leads";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDate, formatDateTime, formatPhone } from "@/lib/utils/format";
import { NextContact, RatingBadge, StageBadge } from "../badges";
import { ProposalsCard } from "../../negociacoes/parts";
import { loadTasks } from "../../equipe/task-data";
import { Tasks } from "../../equipe/tasks";
import { Timeline, type TimelineEvent } from "../timeline";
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
  const converts = lead.status === "open" && writes && can(session, "customers.write");

  const [activities, history, stages, team, { tasks }] = await Promise.all([
    supabase.from("crm_activities").select("id, type, description, occurred_at, next_action_at, user_id")
      .eq("lead_id", id).order("occurred_at", { ascending: false }).limit(100),
    lead.opportunity_id
      ? supabase.from("opportunity_stage_history").select("id, from_stage_id, to_stage_id, changed_by, created_at")
          .eq("opportunity_id", lead.opportunity_id).order("created_at", { ascending: false }).limit(100)
      : { data: [], error: null },
    supabase.from("pipeline_stages").select("id, code, name").order("sort_order"),
    supabase.from("profiles").select("id, full_name, email, is_active").eq("kind", "staff").order("full_name"),
    loadTasks({ related: { type: "lead", id } }),
  ]);
  const failed = activities.error ?? history.error ?? stages.error ?? team.error;
  if (failed) throw new Error(failed.message);

  const person = new Map(team.data!.map((p) => [p.id, p.full_name]));
  const stage = new Map(stages.data!.map((s) => [s.id, s.name]));
  const events: TimelineEvent[] = [
    ...activities.data!.map((a) => ({
      key: a.id, kind: a.type, at: a.occurred_at, who: person.get(a.user_id ?? "") || "Sistema",
      title: ACTIVITY_LABEL[a.type] ?? a.type, text: a.description, next: a.next_action_at,
    })),
    ...history.data!.map((h) => ({
      key: `h${h.id}`, kind: "stage_change", at: h.created_at, who: person.get(h.changed_by ?? "") || "Sistema",
      title: h.from_stage_id ? `Etapa: ${stage.get(h.from_stage_id)} → ${stage.get(h.to_stage_id)}` : `Entrou no funil em “${stage.get(h.to_stage_id)}”`,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const wa = whatsappUrl(lead.whatsapp);
  const call = lead.phone ?? lead.whatsapp;
  const currentStage = stages.data!.find((s) => s.code === lead.stage_code);
  const facts: [string, React.ReactNode][] = [
    ["Responsável pela compra", lead.contact_name],
    ["WhatsApp", lead.whatsapp && formatPhone(lead.whatsapp)],
    ["Telefone", lead.phone && formatPhone(lead.phone)],
    ["E-mail", lead.email],
    ["Cidade", [lead.city, lead.state].filter(Boolean).join(" / ")],
    ["Segmento", lead.segment_name],
    ["Produtos comercializados", lead.products_sold],
    ["Potencial de compra por mês", lead.purchase_potential === null ? null : formatBRL(lead.purchase_potential)],
    ["Origem", lead.source],
    ["Responsável pela prospecção", lead.owner_name],
    ["Cadastrado em", formatDate(lead.created_at)],
    ["Observações", lead.notes],
  ];

  return (
    <div className="space-y-6">
      <Link href="/admin/aquisicao" className="back-link">Voltar para os leads</Link>
      <PageHeader title={lead.company_name ?? "Lead"}>
        <div className="-mt-3 mb-5 flex flex-wrap items-center gap-2">
          <StageBadge code={lead.stage_code} name={lead.stage_name} />{lead.rating ? <RatingBadge rating={lead.rating} /> : <Badge>Sem classificação</Badge>}
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Só abre o aplicativo: a mensagem é escrita e enviada pela pessoa. */}
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("outlineInverted")}>Abrir WhatsApp</a>}
          {call && <a href={`tel:+55${call}`} className={buttonClass("outlineInverted")}>Ligar</a>}
          {writes && <ButtonLink href={`/admin/aquisicao/${id}/editar`} variant={converts ? "outlineInverted" : "primary"}>Editar</ButtonLink>}
          {converts && <ButtonLink href={`/admin/aquisicao/${id}/converter`}>Transformar em cliente</ButtonLink>}
        </div>
      </PageHeader>
      {lead.status === "converted" && (
        <Alert tone="success" title="Este lead já é cliente"><Link href={`/admin/clientes/${lead.converted_customer_id}`} className="font-medium underline">Abrir a ficha do cliente</Link></Alert>
      )}
      {lead.status === "discarded" && (
        <Alert tone="warning" title="Lead perdido">Motivo: {lead.discard_reason}. Para retomar, mude a etapa do funil.</Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          {writes && <ActivityForm target={{ lead_id: id }} open={lead.status === "open"} />}
          <ProposalsCard column="lead_id" id={id} newHref={writes && lead.opportunity_id && lead.status !== "discarded" ? `/admin/negociacoes/nova?negociacao=${lead.opportunity_id}` : null} />
          <Tasks compact tasks={tasks} me={session.userId} canManage={can(session, "tasks.manage")} related={{ type: "lead", id }}
            team={team.data!.filter((p) => p.is_active).map((p) => ({ id: p.id, name: p.full_name || String(p.email) }))} />
          <Timeline events={events} />
        </div>
        <div className="space-y-6">
          <Card className="space-y-3 p-5 text-sm">
            <h2 className="text-base font-semibold text-navy-950">Contatos</h2>
            <div><p className="text-neutral-600">Próximo</p><p><NextContact at={lead.next_contact_at} /></p></div>
            <div><p className="text-neutral-600">Último</p><p>{lead.last_contact_at ? formatDateTime(lead.last_contact_at) : "Nenhum contato registrado"}</p></div>
          </Card>
          {writes && lead.opportunity_id && currentStage && (
            <StageForm key={currentStage.id} opportunityId={lead.opportunity_id} current={currentStage.id} stages={stages.data!} />
          )}
          <Card className="p-5">
            <h2 className="font-semibold text-navy-950">Dados do lead</h2>
            <dl className="mt-3 space-y-3 text-sm">
              {facts.map(([label, value]) => (
                <div key={label}><dt className="text-neutral-600">{label}</dt>
                  <dd className="whitespace-pre-line break-words text-neutral-900">{value || "Não informado"}</dd></div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
