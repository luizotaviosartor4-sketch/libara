import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, Input } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDocument, normalizeDocument } from "@/lib/validation/documents";
import { CUSTOMER_STATUS_LABEL, CUSTOMER_TYPE_LABEL, cn, formatDateTime, formatPhone } from "@/lib/utils/format";
import { StatusActions } from "./status-actions";

export const metadata: Metadata = { title: "Clientes" };

type CustomerRow = {
  id: string; legal_name: string; trade_name: string | null; document: string; person_type: "PF" | "PJ";
  customer_type: string; contact_name: string; email: string; phone: string; status: string;
  status_reason: string | null; created_at: string; tier: { name: string } | null;
};

const TABS = [
  { key: "pending", label: "Aguardando aprovação" },
  { key: "approved", label: "Aprovados" },
  { key: "blocked", label: "Bloqueados" },
  { key: "rejected", label: "Reprovados" },
] as const;
const PAGE_SIZE = 25;

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const session = await requireStaff("customers.read");
  const sp = await searchParams;
  const status = TABS.some((t) => t.key === sp.status) ? sp.status! : "pending";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number(sp.page) || 1);
  const canApprove = can(session, "customers.approve");

  const supabase = await createClient();
  let query = supabase
    .from("customers")
    .select("id, legal_name, trade_name, document, person_type, customer_type, contact_name, email, phone, status, status_reason, created_at, tier:customer_tiers(name)", { count: "exact" })
    .eq("status", status)
    .order("created_at", { ascending: status !== "pending" ? false : true })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (q) {
    const doc = normalizeDocument(q);
    // Busca por documento (prefixo) ou nome. Caracteres especiais do filtro são removidos.
    const safe = q.replace(/[%,()*]/g, " ");
    query = doc.length >= 4 && /\d/.test(doc)
      ? query.ilike("document", `${doc}%`)
      : query.or(`legal_name.ilike.%${safe}%,trade_name.ilike.%${safe}%,email.ilike.%${safe}%`);
  }

  const { data: customers, count, error } = await query;
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-navy-950">Clientes</h1>
          <p className="mt-1 text-sm text-neutral-500">Aprovação, bloqueio e consulta de cadastros empresariais.</p>
        </div>
        <form className="w-full sm:w-72">
          <input type="hidden" name="status" value={status} />
          <Input name="q" defaultValue={q} placeholder="Buscar por nome, e-mail ou CNPJ/CPF" aria-label="Buscar clientes" />
        </form>
      </div>

      <nav className="flex gap-1 overflow-x-auto border-b border-neutral-200">
        {TABS.map((t) => (
          <Link key={t.key} href={`/admin/clientes?status=${t.key}`}
            className={cn("shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
              status === t.key ? "border-accent-600 text-accent-700" : "border-transparent text-neutral-500 hover:text-neutral-800")}>
            {t.label}
          </Link>
        ))}
      </nav>

      {error ? (
        <Card className="p-6 text-sm text-red-700">Erro ao carregar clientes: {error.message}</Card>
      ) : !customers?.length ? (
        <Card className="p-10 text-center text-sm text-neutral-500">
          {q ? "Nenhum cliente encontrado para a busca." : "Nenhum cliente nesta situação."}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Empresa</th>
                  <th className="px-4 py-3 font-medium">Contato</th>
                  <th className="px-4 py-3 font-medium">Perfil</th>
                  <th className="px-4 py-3 font-medium">Cadastro</th>
                  {canApprove && <th className="px-4 py-3 text-right font-medium">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {(customers as unknown as CustomerRow[]).map((c) => (
                  <tr key={c.id} className="align-top hover:bg-neutral-50/60">
                    <td className="px-4 py-3">
                      <Link href={`/admin/clientes/${c.id}`} className="font-medium text-neutral-900 hover:text-accent-700">{c.trade_name || c.legal_name}</Link>
                      {c.trade_name && <p className="text-xs text-neutral-500">{c.legal_name}</p>}
                      <p className="text-xs tabular-nums text-neutral-500">{formatDocument(c.document)}</p>
                      {c.status_reason && <p className="mt-1 text-xs text-red-600">Motivo: {c.status_reason}</p>}
                    </td>
                    <td className="px-4 py-3 text-neutral-700">
                      <p>{c.contact_name}</p>
                      <p className="text-xs text-neutral-500">{c.email}</p>
                      <p className="text-xs text-neutral-500">{formatPhone(c.phone)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <Badge>{CUSTOMER_TYPE_LABEL[c.customer_type as keyof typeof CUSTOMER_TYPE_LABEL]}</Badge>
                        {c.tier?.name && <Badge tone="blue">{c.tier.name}</Badge>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-neutral-500">{formatDateTime(c.created_at)}</td>
                    {canApprove && (
                      <td className="px-4 py-3">
                        <StatusActions customerId={c.id} status={c.status} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-neutral-100 px-4 py-3 text-xs text-neutral-500">
            <span>{count} {count === 1 ? "cliente" : "clientes"} · {CUSTOMER_STATUS_LABEL[status as keyof typeof CUSTOMER_STATUS_LABEL]}</span>
            {totalPages > 1 && (
              <span className="flex gap-3">
                {page > 1 && <Link className="text-accent-700" href={`?status=${status}&q=${encodeURIComponent(q)}&page=${page - 1}`}>Anterior</Link>}
                <span>Página {page} de {totalPages}</span>
                {page < totalPages && <Link className="text-accent-700" href={`?status=${status}&q=${encodeURIComponent(q)}&page=${page + 1}`}>Próxima</Link>}
              </span>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
