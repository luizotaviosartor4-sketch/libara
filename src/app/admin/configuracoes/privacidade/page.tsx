import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { PRIVACY_KINDS, type PrivacyKind } from "@/lib/acquisition";
import { requireStaff } from "@/lib/auth/session";
import { todayBR } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime } from "@/lib/utils/format";
import { AnswerButton, EraseButton, RetentionForm } from "./controls";

export const metadata: Metadata = { title: "Privacidade" };
const WHERE = { lead: { label: "Lead", href: "/admin/aquisicao" }, supplier_lead: { label: "Fornecedor em captação", href: "/admin/captacao" }, customer: { label: "Cliente", href: "/admin/clientes" }, supplier: { label: "Fornecedor", href: "/admin/fornecedores" } } as const;
type Match = { entity: keyof typeof WHERE; id: string; name: string; contact: string | null; blocked: boolean; converted: boolean };
const LIMIT = 20;

export default async function PrivacySettingsPage() {
  await requireStaff("settings.write");
  const supabase = await createClient();
  const [open, closed, saved] = await Promise.all([
    supabase.from("privacy_requests").select("*").eq("status", "open").order("due_on").order("created_at").limit(50),
    supabase.from("privacy_requests").select("id, kind, status, answer, created_at, handled_at").neq("status", "open").order("created_at", { ascending: false }).limit(20),
    supabase.from("settings").select("value").eq("key", "privacy").maybeSingle(),
  ]);
  const failed = open.error ?? closed.error ?? saved.error;
  if (failed) throw new Error(failed.message);
  const months = Number((saved.data?.value as { retention_months?: number } | null)?.retention_months ?? 24), limit = new Date();
  limit.setMonth(limit.getMonth() - months);
  const before = limit.toISOString(), quiet = `last_contact_at.lt.${before},and(last_contact_at.is.null,created_at.lt.${before})`;
  const [matches, leads, suppliers] = await Promise.all([
    Promise.all(open.data!.map(async (r) => {
      const { data, error } = await supabase.rpc("privacy_matches", { p_request: r.id });
      if (error) throw new Error(error.message);
      return data as Match[];
    })),
    supabase.from("leads").select("id, company_name, last_contact_at, created_at", { count: "exact" }).is("converted_customer_id", null).or(quiet).or("phone.not.is.null,whatsapp.not.is.null,email.not.is.null").order("created_at").limit(LIMIT),
    supabase.from("supplier_leads").select("id, company_name, last_contact_at, created_at", { count: "exact" }).is("supplier_id", null).or(quiet).or("phone.not.is.null,whatsapp.not.is.null,email.not.is.null").order("created_at").limit(LIMIT),
  ]);
  const oldFailed = leads.error ?? suppliers.error;
  if (oldFailed) throw new Error(oldFailed.message);
  const old = [...leads.data!.map((l) => ({ ...l, entity: "lead" as const })), ...suppliers.data!.map((l) => ({ ...l, entity: "supplier_lead" as const }))], oldTotal = (leads.count ?? 0) + (suppliers.count ?? 0), today = todayBR();
  return (
    <div className="space-y-5 lg:max-w-3xl">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="font-semibold text-navy-950">Pedidos sobre dados pessoais</h2><p className="text-sm text-neutral-600">Chegam pela página de privacidade do site. Prazo de 15 dias.</p></div>
          <ButtonLink href="/privacidade" variant="outline" size="sm">Ver a página</ButtonLink>
        </div>
        {!open.data!.length ? <p className="mt-4 text-sm text-neutral-600">Nenhum pedido em aberto.</p> : (
          <ul className="mt-4 divide-y divide-neutral-100 border-t border-neutral-100">
            {open.data!.map((r, i) => (
              <li key={r.id} className="space-y-3 py-5 text-sm">
                <div className="flex flex-wrap items-center gap-2"><h3 className="font-medium text-navy-950">{PRIVACY_KINDS[r.kind as PrivacyKind].short}</h3><Badge tone={r.due_on < today ? "red" : "amber"}>{r.due_on < today ? "Atrasado desde" : "Responder até"} {r.due_on.split("-").reverse().join("/")}</Badge></div>
                <p className="break-words text-neutral-800">{[r.name, r.contact].filter(Boolean).join(" · ")}</p>
                {r.message && <p className="whitespace-pre-line break-words text-neutral-700">{r.message}</p>}
                <p className="text-xs text-neutral-600">Recebido em {formatDateTime(r.created_at)}. Confirme que quem pediu é o dono do contato antes de mandar ou apagar dados.</p>
                {!matches[i]!.length ? <p className="rounded-xl bg-neutral-50 px-4 py-3 text-neutral-700">Nenhum cadastro com este contato.</p> : (
                  <ul className="divide-y divide-neutral-200 rounded-xl bg-neutral-50 px-4">
                    {matches[i]!.map((m) => (
                      <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <span className="min-w-0"><Link href={`${WHERE[m.entity].href}/${m.id}`} className="break-words font-medium text-navy-950 underline">{m.name}</Link><span className="block text-neutral-600">{WHERE[m.entity].label}{m.contact && ` · ${m.contact}`}</span></span>
                        {(m.entity === "lead" || m.entity === "supplier_lead") && !m.converted ? <EraseButton entity={m.entity} id={m.id} name={m.name} /> : <span className="text-xs text-neutral-600">Trate na ficha: pedidos e notas têm prazo legal</span>}
                      </li>
                    ))}
                  </ul>
                )}
                <AnswerButton id={r.id} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Contatos parados</h2>
        <p className="text-sm text-neutral-600">Quem não virou negócio e está sem contato há muito tempo. O sistema só mostra: apagar é decisão sua.</p>
        <RetentionForm key={months} months={months} />
        {!oldTotal ? <p className="mt-4 text-sm text-neutral-600">Nenhum contato parado há mais de {months} meses.</p> : (
          <>
            <p className="mt-4 text-sm font-medium text-neutral-900">{oldTotal.toLocaleString("pt-BR")} {oldTotal === 1 ? "contato passou" : "contatos passaram"} do prazo{oldTotal > old.length && `. Aqui estão os ${old.length} mais antigos`}</p>
            <ul className="mt-2 divide-y divide-neutral-100 border-t border-neutral-100 text-sm">
              {old.map((l) => <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="min-w-0"><Link href={`${WHERE[l.entity].href}/${l.id}`} className="break-words font-medium text-navy-950 underline">{l.company_name}</Link><span className="block text-neutral-600">{l.last_contact_at ? `Último contato em ${formatDate(l.last_contact_at)}` : `Cadastrado em ${formatDate(l.created_at)}, sem contato`}</span></span><EraseButton entity={l.entity} id={l.id} name={l.company_name} /></li>)}
            </ul>
          </>
        )}
      </Card>
      {closed.data!.length > 0 && (
        <Card className="p-5 sm:p-6">
          <h2 className="font-semibold text-navy-950">Pedidos encerrados</h2>
          <ul className="mt-3 divide-y divide-neutral-100 border-t border-neutral-100 text-sm">
            {closed.data!.map((r) => <li key={r.id} className="py-3"><p className="flex flex-wrap items-center gap-2 font-medium text-neutral-900">{PRIVACY_KINDS[r.kind as PrivacyKind].short}<Badge tone={r.status === "done" ? "green" : "neutral"}>{r.status === "done" ? "Atendido" : "Não atendido"}</Badge></p>{r.answer && <p className="break-words text-neutral-700">{r.answer}</p>}<p className="text-xs text-neutral-600">Recebido em {formatDateTime(r.created_at)}{r.handled_at && `, encerrado em ${formatDateTime(r.handled_at)}`}</p></li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}
