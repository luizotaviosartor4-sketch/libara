import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, buttonClass, ButtonLink, Card } from "@/components/ui";
import { WhatsAppButton } from "../../whatsapp/button";
import { Fold } from "@/components/ui/fold";
import { SideBadge } from "@/components/ui/side";
import { PageHeader } from "@/components/ui/page-header";
import { IDLE_TIMES, isOpenStage, SUPPLIER_STAGES, type IdleTime, type SupplierStage } from "@/lib/acquisition";
import { can, requireStaff } from "@/lib/auth/session";
import { ACTIVITY_LABEL, whatsappUrl } from "@/lib/crm/leads";
import { CONDITIONS, EVIDENCE, lotQty, type Condition, type Evidence } from "@/lib/lots";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDate, formatDateTime, formatPhone } from "@/lib/utils/format";
import { formatDocument } from "@/lib/validation/documents";
import { ActivityForm } from "../../aquisicao/[id]/panels";
import { NextContact } from "../../aquisicao/badges";
import { OriginCard } from "../../aquisicao/origin";
import { SwitchSideCard } from "../../aquisicao/side-switch";
import { Timeline, type TimelineEvent } from "../../aquisicao/timeline";
import { loadTasks } from "../../equipe/task-data";
import { Tasks } from "../../equipe/tasks";
import { ConvertButton, SupplierStageForm } from "./panels";

export const metadata: Metadata = { title: "Fornecedor em captação" };

export default async function SupplierLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("crm.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [lead, activities, history, team, { tasks }, twin] = await Promise.all([
    supabase.from("v_supplier_leads").select("*").eq("id", id).maybeSingle(),
    supabase.from("crm_activities").select("id, type, description, occurred_at, next_action_at, user_id").eq("supplier_lead_id", id).order("occurred_at", { ascending: false }).limit(100),
    supabase.from("supplier_lead_history").select("id, from_stage, to_stage, note, changed_by, created_at").eq("supplier_lead_id", id).order("id", { ascending: false }).limit(100),
    supabase.from("profiles").select("id, full_name, email, is_active").eq("kind", "staff").order("full_name"),
    loadTasks({ related: { type: "supplier_lead", id } }),
    supabase.from("v_both_sides").select("lead_name").eq("supplier_lead_id", id).order("checked").order("lead_id").limit(1),
  ]);
  const failed = lead.error ?? activities.error ?? history.error ?? team.error ?? twin.error;
  if (failed) throw new Error(failed.message);
  const l = lead.data;
  if (!l) notFound();

  const name = l.company_name!, stage = l.stage as SupplierStage, open = isOpenStage(stage), blocked = l.blocked_at !== null, writes = can(session, "crm.write");
  const person = new Map(team.data!.map((p) => [p.id, p.full_name || String(p.email)]));
  const label = (s: string) => SUPPLIER_STAGES[s as SupplierStage].label;
  const events: TimelineEvent[] = [
    ...activities.data!.map((a) => ({ key: a.id, kind: a.type, at: a.occurred_at, who: person.get(a.user_id ?? "") ?? "Sistema", title: ACTIVITY_LABEL[a.type] ?? a.type, text: a.description, next: a.next_action_at })),
    ...history.data!.map((h) => ({ key: `h${h.id}`, kind: "stage_change", at: h.created_at, who: person.get(h.changed_by ?? "") ?? "Sistema", title: h.from_stage ? `Etapa: ${label(h.from_stage)} → ${label(h.to_stage)}` : "Entrou na captação", text: h.note ?? undefined })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const wa = blocked ? null : whatsappUrl(l.whatsapp ?? l.phone), call = blocked ? null : (l.phone ?? l.whatsapp);
  const evidence = EVIDENCE[l.evidence as Evidence];
  const stock: [string, React.ReactNode][] = [
    ["O que ela tem", l.products], ["Categoria", l.category_name], ["Quantidade", l.quantity !== null && lotQty(l.quantity, l.unit!)], ["Valor desejado pelo total", l.asked_value !== null && formatBRL(l.asked_value)],
    ["Condição", CONDITIONS[l.condition as Condition]], ["Parado há", IDLE_TIMES[l.idle_time as IdleTime]], ["Onde não pode ser vendido", l.resale_note],
  ];
  const facts: [string, React.ReactNode][] = [
    ["CNPJ", l.document && formatDocument(l.document)], ["Com quem falar", l.contact_name], ["WhatsApp", l.whatsapp && formatPhone(l.whatsapp)], ["Telefone", l.phone && formatPhone(l.phone)], ["E-mail", l.email],
    ["Cidade", [l.city, l.state].filter(Boolean).join(" / ")], ["Responsável", l.owner_name], ["Cadastrado em", formatDate(l.created_at)], ["Observações", l.notes],
  ];
  return (
    <div className="space-y-6">
      <Link href="/admin/captacao" className="back-link">Voltar para a captação</Link>
      <PageHeader title={name}>
        <div className="-mt-3 mb-5 flex flex-wrap items-center gap-2"><SideBadge side="supplier" /><Badge tone={SUPPLIER_STAGES[stage].tone}>{SUPPLIER_STAGES[stage].label}</Badge><Badge tone={evidence.tone}>{evidence.label}</Badge></div>
        <div className="flex flex-wrap gap-2">
          {wa && <WhatsAppButton entity="supplier_lead" id={id} name={name} className={buttonClass("primary")}>WhatsApp</WhatsAppButton>}
          {call && <a href={`tel:+55${call}`} className={buttonClass("outlineInverted")}>Ligar</a>}
          {writes && <ButtonLink href={`/admin/captacao/${id}/editar`} variant="outlineInverted">Editar</ButtonLink>}
          {open && writes && can(session, "suppliers.write") && <ConvertButton id={id} name={name} document={l.document ? formatDocument(l.document) : ""} products={l.products} canLot={can(session, "lots.write")} />}
        </div>
      </PageHeader>
      {blocked && <Alert tone="warning" title="Não contatar">Pedido em {formatDate(l.blocked_at)}: {l.blocked_reason}</Alert>}
      {stage === "won" && <Alert tone="success" title="Já virou fornecedor">{can(session, "suppliers.read") ? <Link href={`/admin/fornecedores/${l.supplier_id}`} className="font-medium underline">Abrir a ficha do fornecedor</Link> : "A ficha está em Fornecedores."}</Alert>}
      {stage === "lost" && <Alert tone="warning" title="Perdido">Motivo: {l.lost_reason}. Para retomar, mude a etapa.</Alert>}
      <Card className="grid grid-cols-2 gap-4 p-5 text-sm">
        <div><p className="text-neutral-600">Próximo contato</p><p><NextContact at={l.next_contact_at} /></p></div>
        <div><p className="text-neutral-600">Último contato</p><p>{l.last_contact_at ? formatDateTime(l.last_contact_at) : "Nenhum registrado"}</p></div>
      </Card>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          {writes && <ActivityForm target={{ supplier_lead_id: id }} open={open} blocked={blocked} />}
          {writes && stage !== "won" && <SupplierStageForm key={stage} id={id} current={stage} />}
          <Fold title="Estoque oferecido" note={l.products || "Ainda não informado"}>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">{stock.map(([k, v]) => <div key={k}><dt className="text-neutral-600">{k}</dt><dd className="break-words text-neutral-900">{v || "Não informado"}</dd></div>)}</dl>
            <p className="mt-4 border-t border-neutral-100 pt-4 text-sm leading-relaxed text-neutral-700"><span className="font-medium text-neutral-900">{evidence.label}.</span> {l.evidence_note || evidence.hint}</p>
          </Fold>
          <Fold title="Dados da empresa" note={`${facts.filter(([, v]) => v).length} de ${facts.length} preenchidos`}>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">{facts.map(([k, v]) => <div key={k}><dt className="text-neutral-600">{k}</dt><dd className="whitespace-pre-line break-words text-neutral-900">{v || "Não informado"}</dd></div>)}</dl>
          </Fold>
          <Tasks compact tasks={tasks} me={session.userId} canManage={can(session, "tasks.manage")} related={{ type: "supplier_lead", id }} team={team.data!.filter((p) => p.is_active).map((p) => ({ id: p.id, name: person.get(p.id)! }))} />
        </div>
        <div className="space-y-6">
          <Timeline events={events} />
          <OriginCard entity="supplier_lead" id={id} name={name} data={l} canEdit={writes} />
          {writes && stage !== "won" && <SwitchSideCard entity="supplier_lead" id={id} name={name} twin={twin.data![0]?.lead_name ?? null} />}
        </div>
      </div>
    </div>
  );
}
