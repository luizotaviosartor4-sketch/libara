import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccessCard } from "@/components/access-card";
import { Alert, Badge, buttonClass, Card, HeroArt } from "@/components/ui";
import { ActiveToggle } from "@/components/ui/active-toggle";
import { can, requireStaff } from "@/lib/auth/session";
import { LOT_STATUS, lotQty, type LotStatus } from "@/lib/lots";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDate, formatPhone } from "@/lib/utils/format";
import { formatDocument } from "@/lib/validation/documents";
import { whatsappUrl } from "@/lib/crm/leads";
import { siteUrl } from "@/lib/validation/suppliers";
import { NextContact } from "../../aquisicao/badges";
import { Avatar, ContactShortcuts } from "../../clientes/parts";
import { loadTasks } from "../../equipe/task-data";
import { Tasks } from "../../equipe/tasks";
import { setSupplierActiveAction } from "../actions";
import { createSupplierAccessAction, removeSupplierAccessAction, resetSupplierAccessAction } from "./access-actions";
import { Evaluations } from "./evaluations";
import { Negotiations } from "./negotiations";

export const metadata: Metadata = { title: "Fornecedor" };

export default async function SupplierPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("suppliers.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const writes = can(session, "suppliers.write");
  const supabase = await createClient();
  const [supplier, negotiations, evaluations, team, { tasks }, products, lots, logins] = await Promise.all([
    supabase.from("v_suppliers").select("*").eq("id", id).maybeSingle(),
    supabase.from("supplier_negotiations").select("id, subject, status, terms, estimated_value, next_action_at, created_at, created_by").eq("supplier_id", id).order("created_at", { ascending: false }).limit(100),
    supabase.from("supplier_evaluations").select("id, quality, delivery, price, service, comment, created_at, evaluated_by").eq("supplier_id", id).order("created_at", { ascending: false }).limit(200),
    supabase.from("profiles").select("id, full_name, email, is_active").eq("kind", "staff").order("full_name"),
    loadTasks({ related: { type: "supplier", id } }),
    supabase.from("supplier_products").select("cost_price, is_preferred, products!inner(id, name, sku, active)").eq("supplier_id", id).eq("products.active", true).limit(200),
    can(session, "lots.read") ? supabase.from("lots").select("id, number, title, quantity, unit, asking_price, status").eq("supplier_id", id).order("status_at", { ascending: false }).limit(50) : null,
    supabase.from("supplier_users").select("user_id, profiles(full_name, email)").eq("supplier_id", id).order("created_at"),
  ]);
  const failed = [supplier, negotiations, evaluations, team, products, lots, logins].find((r) => r?.error)?.error;
  if (failed) throw new Error(failed.message);
  const s = supplier.data;
  if (!s) notFound();

  const name = s.name!;
  const items = products.data!.sort((a, b) => a.products.name.localeCompare(b.products.name, "pt-BR"));
  const person = new Map(team.data!.map((p) => [p.id, p.full_name || String(p.email)]));
  const site = siteUrl(s.website);
  const reachable = s.whatsapp || s.phone || s.email;
  const conditions: [string, React.ReactNode][] = [
    ["Pagamento", s.payment_terms],
    ["Prazo de entrega", s.lead_time_days === null ? null : `${s.lead_time_days} ${s.lead_time_days === 1 ? "dia" : "dias"}`],
    ["Condições", s.commercial_conditions],
  ];
  const facts: [string, React.ReactNode][] = [
    ["Empresa", s.legal_name],
    ["CNPJ ou CPF", s.document && formatDocument(s.document)],
    ["Contato", s.contact_name],
    ["WhatsApp", s.whatsapp && formatPhone(s.whatsapp)],
    ["Telefone", s.phone && formatPhone(s.phone)],
    ["E-mail", s.email],
    ["Site", site ? <a href={site} target="_blank" rel="noopener noreferrer" className="font-medium text-accent-700 hover:underline">{s.website}</a> : s.website],
    ["Cidade", [s.city, s.state].filter(Boolean).join(" / ")],
    ["Observações", s.notes],
  ];
  const Facts = ({ items }: { items: [string, React.ReactNode][] }) => (
    <dl className="mt-3 space-y-3 text-sm">
      {items.map(([label, value]) => <div key={label}><dt className="text-neutral-600">{label}</dt><dd className="whitespace-pre-line break-words text-neutral-900">{value || "Não informado"}</dd></div>)}
    </dl>
  );

  return (
    <div className="space-y-5">
      <Link href="/admin/fornecedores" className="back-link">Voltar para os fornecedores</Link>
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <div className="flex items-start gap-4">
            <Avatar name={name} large side="supplier" />
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-2xl font-bold leading-tight sm:text-3xl">{name}</h1>
              <p className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone={s.active ? "green" : "neutral"}>{s.active ? "Ativo" : "Inativo"}</Badge>
                {s.segment_names!.map((n) => <Badge key={n}>{n}</Badge>)}
              </p>
            </div>
          </div>
          {reachable && <div className="mt-6 flex max-w-md gap-2"><ContactShortcuts contact={{ entity: "supplier", id }} labels name={name} phone={s.phone} whatsapp={s.whatsapp ?? s.phone} email={s.email} /></div>}
        </div>
      </section>

      {!s.active && <Alert tone="warning" title="Fornecedor inativo">Ele não aparece na lista principal. Reative para voltar a usar.</Alert>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          <Card className="grid grid-cols-2 gap-4 p-5 text-sm">
            <div><p className="text-neutral-600">Próximo retorno</p><p className="mt-0.5 font-medium"><NextContact at={s.next_action_at} /></p></div>
            <div><p className="text-neutral-600">Negociações abertas</p><p className="mt-0.5 font-medium text-neutral-900">{s.open_negotiations || "Nenhuma"}</p></div>
          </Card>
          <Card className="p-5">
            <h2 className="font-semibold text-navy-950">Produtos disponíveis</h2>
            <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-neutral-800">{s.products_available || (items.length ? "" : "Não informado")}</p>
            {items.length > 0 && (
              <ul className="mt-3 divide-y divide-neutral-100 border-t border-neutral-100 text-sm">
                {items.map(({ products: p, cost_price, is_preferred }) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0"><Link href={`/admin/produtos/${p.id}`} className="break-words font-medium text-navy-950 hover:underline">{p.name}</Link><span className="block text-neutral-600">{String(p.sku)}{is_preferred && " · principal"}</span></span>
                    <span className="shrink-0 font-medium tabular-nums text-neutral-900">{cost_price === null ? "Sem preço" : formatBRL(cost_price)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {lots && (
            <Card className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold text-navy-950">Lotes oferecidos</h2>
                {s.active && can(session, "lots.write") && <Link href={`/admin/lotes/novo?fornecedor=${id}`} className={buttonClass("outline", "sm")}>Novo lote</Link>}
              </div>
              {!lots.data!.length ? <p className="mt-2 text-sm text-neutral-600">Nenhum lote deste fornecedor.</p> : (
                <ul className="mt-3 divide-y divide-neutral-100 border-t border-neutral-100 text-sm">
                  {lots.data!.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-3 py-3">
                      <span className="min-w-0"><Link href={`/admin/lotes/${l.id}`} className="break-words font-medium text-navy-950 hover:underline">{l.title}</Link><span className="block text-neutral-600">{lotQty(l.quantity, l.unit)}{l.asking_price !== null && ` · ${formatBRL(l.asking_price)} cada`}</span></span>
                      <span className="shrink-0"><Badge tone={LOT_STATUS[l.status as LotStatus].tone}>{LOT_STATUS[l.status as LotStatus].label}</Badge></span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          <Negotiations supplierId={id} name={name} canWrite={writes}
            items={negotiations.data!.map((n) => ({ id: n.id, subject: n.subject, status: n.status, terms: n.terms, value: n.estimated_value, next: n.next_action_at, at: n.created_at, who: person.get(n.created_by ?? "") ?? "Sistema" }))} />
          <Tasks compact tasks={tasks} me={session.userId} canManage={can(session, "tasks.manage")} related={{ type: "supplier", id }}
            team={team.data!.filter((p) => p.is_active).map((p) => ({ id: p.id, name: person.get(p.id)! }))} />
        </div>
        <div className="space-y-5">
          {writes && (
            <AccessCard side="supplier" owner={id} open={s.active!} contact={s.contact_name ?? ""} email={String(s.email ?? "")} whatsapp={whatsappUrl(s.whatsapp ?? s.phone)}
              actions={{ create: createSupplierAccessAction, reset: resetSupplierAccessAction, remove: removeSupplierAccessAction }}
              people={logins.data!.map((l) => ({ id: l.user_id, name: l.profiles?.full_name ?? "", email: String(l.profiles?.email ?? "") }))} />
          )}
          <Card className="p-5"><h2 className="font-semibold text-navy-950">Condições comerciais</h2><Facts items={conditions} /></Card>
          <Evaluations supplierId={id} name={name} score={s.score} canWrite={writes}
            items={evaluations.data!.map(({ created_at, evaluated_by, ...e }) => ({ ...e, at: created_at, who: person.get(evaluated_by ?? "") ?? "Sistema" }))} />
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold text-navy-950">Dados do fornecedor</h2>
              {writes && <Link href={`/admin/fornecedores/${id}/editar`} className={buttonClass("outline", "sm")}>Editar</Link>}
            </div>
            <Facts items={[...facts, ["Cadastrado em", formatDate(s.created_at)]]} />
            {writes && <div className="mt-5 border-t border-neutral-100 pt-4"><ActiveToggle key={String(s.active)} id={id} active={s.active!} noun="fornecedor" note="Ele sai da lista de ativos. O histórico continua guardado." action={setSupplierActiveAction} /></div>}
          </Card>
        </div>
      </div>
    </div>
  );
}
