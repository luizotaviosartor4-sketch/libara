import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Calculator } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { PageHeader, Table, Td, Th } from "@/components/admin";
import { ConfirmButton } from "@/components/admin/submit-button";
import { ProductImage } from "@/components/store/product-image";
import { STAFF_ROLE_LABEL, type StaffRole } from "@/lib/auth/permissions";
import { can, requireStaff } from "@/lib/auth/session";
import { catalogByIds } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";
import { formatDocument } from "@/lib/validation/documents";
import {
  CUSTOMER_STATUS_LABEL, CUSTOMER_TYPE_LABEL, ORDER_STATUS_LABEL, formatBRL, formatCEP, formatDate, formatDateTime, formatPhone,
} from "@/lib/utils/format";
import { StatusActions } from "../status-actions";
import { deleteNoteAction, removeBuyerAction } from "../actions";
import { CommercialForm, InviteBuyerForm, NoteForm } from "./forms";

export const metadata: Metadata = { title: "Cliente" };

type Customer = {
  id: string; legal_name: string; trade_name: string | null; document: string; person_type: "PF" | "PJ";
  customer_type: keyof typeof CUSTOMER_TYPE_LABEL; contact_name: string; email: string; phone: string;
  state_registration: string | null; business_segment: string | null; monthly_volume_estimate: number | null;
  website: string | null; status: keyof typeof CUSTOMER_STATUS_LABEL; status_reason: string | null;
  tier_id: string | null; price_list_id: string | null; credit_limit: number; assigned_seller_id: string | null;
  approved_at: string | null; last_order_at: string | null; created_at: string;
};

const STATUS_TONE = { pending: "amber", approved: "green", blocked: "red", rejected: "red" } as const;

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("customers.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const canWrite = can(session, "customers.write");
  const canOrders = can(session, "orders.read");

  const [
    { data: cRaw }, { data: addresses }, { data: users }, { data: notes }, { data: favs },
    { data: tiers }, { data: lists }, { data: staff }, orders,
  ] = await Promise.all([
    supabase.from("customers").select("*").eq("id", id).maybeSingle(),
    supabase.from("customer_addresses").select("*").eq("customer_id", id).order("is_default_shipping", { ascending: false }),
    supabase.from("customer_users").select("user_id, is_owner, created_at, profile:profiles(full_name, email, phone, last_seen_at)").eq("customer_id", id).order("is_owner", { ascending: false }),
    supabase.from("customer_notes").select("id, note, created_at, created_by, author:profiles(full_name)").eq("customer_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("favorites").select("product_id").eq("customer_id", id).order("created_at", { ascending: false }).limit(12),
    supabase.from("customer_tiers").select("id, name").order("sort_order"),
    supabase.from("price_lists").select("id, name").eq("active", true).order("name"),
    supabase.from("profiles").select("id, full_name, email, staff_role").eq("kind", "staff").eq("is_active", true).order("full_name"),
    canOrders
      ? supabase.from("orders").select("id, number, status, total, created_at", { count: "exact" }).eq("customer_id", id).order("created_at", { ascending: false }).limit(5)
      : Promise.resolve({ data: null, count: null }),
  ]);
  if (!cRaw) notFound();
  const c = cRaw as Customer;
  const favorites = await catalogByIds(((favs ?? []) as { product_id: string }[]).map((f) => f.product_id));
  const tierName = ((tiers ?? []) as { id: string; name: string }[]).find((t) => t.id === c.tier_id)?.name;
  const sellers = ((staff ?? []) as { id: string; full_name: string; email: string; staff_role: StaffRole }[]).map((s) => ({
    id: s.id, name: `${s.full_name || s.email} · ${STAFF_ROLE_LABEL[s.staff_role]}`,
  }));
  const userRows = (users ?? []) as unknown as { user_id: string; is_owner: boolean; created_at: string; profile: { full_name: string; email: string; phone: string | null; last_seen_at: string | null } | null }[];
  const noteRows = (notes ?? []) as unknown as { id: string; note: string; created_at: string; created_by: string | null; author: { full_name: string } | null }[];
  const orderRows = (orders.data ?? []) as { id: string; number: string; status: string; total: number; created_at: string }[];

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: `/admin/clientes?status=${c.status}`, label: "Clientes" }}
        title={c.trade_name || c.legal_name}
        description={`${c.trade_name ? `${c.legal_name} · ` : ""}${c.person_type === "PJ" ? "CNPJ" : "CPF"} ${formatDocument(c.document)}`}
        actions={
          <>
            <Badge tone={STATUS_TONE[c.status]}>{CUSTOMER_STATUS_LABEL[c.status]}</Badge>
            <Badge>{CUSTOMER_TYPE_LABEL[c.customer_type]}</Badge>
            {tierName && <Badge tone="blue">{tierName}</Badge>}
            {can(session, "customers.approve") && <StatusActions customerId={c.id} status={c.status} />}
          </>
        }
      />
      {c.status_reason && <p className="text-sm text-red-600">Motivo: {c.status_reason}</p>}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2">
          <h2 className="font-semibold text-navy-950">Dados cadastrais</h2>
          <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Item label="Responsável" value={c.contact_name} />
            <Item label="E-mail" value={<a href={`mailto:${c.email}`} className="text-accent-700 hover:underline">{c.email}</a>} />
            <Item label="Telefone" value={<a href={`https://wa.me/55${c.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="text-accent-700 hover:underline">{formatPhone(c.phone)}</a>} />
            <Item label="Inscrição estadual" value={c.state_registration || "—"} />
            <Item label="Segmento" value={c.business_segment || "—"} />
            <Item label="Compra mensal estimada" value={c.monthly_volume_estimate ? formatBRL(c.monthly_volume_estimate) : "—"} />
            <Item label="Site" value={c.website || "—"} />
            <Item label="Cadastro" value={formatDateTime(c.created_at)} />
            <Item label="Aprovado em" value={formatDateTime(c.approved_at)} />
            <Item label="Último pedido" value={formatDate(c.last_order_at)} />
          </dl>
        </Card>

        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-semibold text-navy-950">Condições comerciais</h2>
            {c.status === "approved" && (
              <Link href={`/admin/precos/simulador?cliente=${c.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-accent-700 hover:underline">
                <Calculator className="h-3.5 w-3.5" /> Simular preço
              </Link>
            )}
          </div>
          <CommercialForm customerId={c.id} disabled={!canWrite}
            values={{ tier_id: c.tier_id, price_list_id: c.price_list_id, assigned_seller_id: c.assigned_seller_id, credit_limit: c.credit_limit }}
            tiers={(tiers ?? []) as { id: string; name: string }[]} priceLists={(lists ?? []) as { id: string; name: string }[]} sellers={sellers} />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="font-semibold text-navy-950">Compradores com acesso</h2>
          <ul className="mt-3 divide-y divide-neutral-100">
            {userRows.map((u) => (
              <li key={u.user_id} className="flex items-start justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium text-neutral-900">{u.profile?.full_name || "—"} {u.is_owner && <span className="ml-1"><Badge tone="blue">Responsável</Badge></span>}</p>
                  <p className="text-xs text-neutral-500">{u.profile?.email}{u.profile?.phone ? ` · ${formatPhone(u.profile.phone)}` : ""}</p>
                  <p className="text-xs text-neutral-400">Desde {formatDate(u.created_at)}{u.profile?.last_seen_at ? ` · último acesso ${formatDateTime(u.profile.last_seen_at)}` : ""}</p>
                </div>
                {canWrite && !u.is_owner && (
                  <form action={removeBuyerAction}>
                    <input type="hidden" name="customer_id" value={c.id} />
                    <input type="hidden" name="user_id" value={u.user_id} />
                    <ConfirmButton size="sm" variant="ghost" className="text-red-600" message={`Remover o acesso de ${u.profile?.email}? O login será excluído.`}>Remover</ConfirmButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {canWrite && <InviteBuyerForm customerId={c.id} />}
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold text-navy-950">Anotações internas</h2>
          <div className="mt-3">{canWrite && <NoteForm customerId={c.id} />}</div>
          {noteRows.length === 0 ? (
            <p className="mt-4 text-sm text-neutral-500">Nenhuma anotação.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {noteRows.map((n) => (
                <li key={n.id} className="rounded-lg bg-neutral-50 p-3 text-sm">
                  <p className="whitespace-pre-line text-neutral-800">{n.note}</p>
                  <div className="mt-1 flex items-center justify-between text-xs text-neutral-500">
                    <span>{n.author?.full_name || "Equipe"} · {formatDateTime(n.created_at)}</span>
                    {n.created_by === session.userId && canWrite && (
                      <form action={deleteNoteAction}>
                        <input type="hidden" name="id" value={n.id} />
                        <input type="hidden" name="customer_id" value={c.id} />
                        <ConfirmButton size="sm" variant="ghost" className="h-6 px-1.5 text-xs" message="Apagar esta anotação?">Apagar</ConfirmButton>
                      </form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="font-semibold text-navy-950">Endereços</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {((addresses ?? []) as { id: string; label: string; recipient: string; street: string; number: string; complement: string | null; district: string; city: string; state: string; zip_code: string; is_default_shipping: boolean; is_billing: boolean }[]).map((a) => (
              <div key={a.id} className="rounded-lg border border-neutral-200 p-3 text-sm text-neutral-700">
                <p className="mb-1 flex flex-wrap gap-1 font-medium text-neutral-900">
                  {a.label}
                  {a.is_default_shipping && <Badge tone="blue">Entrega</Badge>}
                  {a.is_billing && <Badge>Cobrança</Badge>}
                </p>
                <p>{a.street}, {a.number}{a.complement ? ` — ${a.complement}` : ""}</p>
                <p>{a.district} · {a.city}/{a.state} · CEP {formatCEP(a.zip_code)}</p>
                <p className="text-xs text-neutral-500">Recebedor: {a.recipient}</p>
              </div>
            ))}
            {!addresses?.length && <p className="text-sm text-neutral-500">Nenhum endereço.</p>}
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold text-navy-950">Produtos favoritos</h2>
          {favorites.length === 0 ? <p className="mt-3 text-sm text-neutral-500">Nenhum favorito.</p> : (
            <ul className="mt-3 divide-y divide-neutral-100">
              {favorites.map((f) => (
                <li key={f.id} className="flex items-center gap-3 py-2 text-sm">
                  <ProductImage path={f.cover_image} alt="" className="h-10 w-10 rounded border border-neutral-100" />
                  <div className="min-w-0">
                    <Link href={`/produto/${f.slug}`} className="block truncate font-medium text-neutral-900 hover:text-accent-700">{f.name}</Link>
                    <p className="text-xs text-neutral-500">SKU {f.sku}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {canOrders && (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between p-6 pb-3">
            <h2 className="font-semibold text-navy-950">Últimos pedidos</h2>
            <span className="text-xs text-neutral-500">{orders.count ?? 0} no total</span>
          </div>
          {orderRows.length === 0 ? <p className="px-6 pb-6 text-sm text-neutral-500">Nenhum pedido ainda.</p> : (
            <Table>
              <thead><tr><Th>Pedido</Th><Th>Data</Th><Th>Status</Th><Th className="text-right">Total</Th></tr></thead>
              <tbody className="divide-y divide-neutral-100">
                {orderRows.map((o) => (
                  <tr key={o.id}><Td className="font-medium">{o.number}</Td><Td>{formatDateTime(o.created_at)}</Td><Td>{ORDER_STATUS_LABEL[o.status] ?? o.status}</Td><Td className="text-right tabular-nums">{formatBRL(o.total)}</Td></tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}
    </div>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-neutral-500">{label}</dt>
      <dd className="mt-0.5 font-medium text-neutral-900">{value}</dd>
    </div>
  );
}
