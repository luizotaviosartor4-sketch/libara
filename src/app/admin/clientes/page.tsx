import type { Metadata } from "next";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { Badge, ButtonLink, Card, FloatingSquares, StoreScene } from "@/components/ui";
import { SearchBox } from "@/components/ui/search-box";
import { can, requireStaff, type CustomerStatus } from "@/lib/auth/session";
import { whatsappUrl } from "@/lib/crm/leads";
import { createClient } from "@/lib/supabase/server";
import { formatDocument, normalizeDocument } from "@/lib/validation/documents";
import { CUSTOMER_TYPE_LABEL, cn, formatDate, formatPhone } from "@/lib/utils/format";
import { StatusActions } from "./status-actions";
import { StatusTabs } from "./status-tabs";

export const metadata: Metadata = { title: "CRM" };

const STATUSES: readonly CustomerStatus[] = ["pending", "approved", "blocked", "rejected"];
const PAGE_SIZE = 24;

const EMPTY: Record<CustomerStatus, [title: string, text: string]> = {
  pending: ["Tudo em dia por aqui", "Nenhum cadastro esperando aprovação. Quando uma loja se cadastrar, ela aparece nesta tela."],
  approved: ["Seus clientes vão aparecer aqui", "Assim que você aprovar um cadastro, a loja entra nesta lista."],
  blocked: ["Nenhum cliente bloqueado", "Clientes bloqueados deixam de comprar e ficam guardados aqui."],
  rejected: ["Nenhum cadastro reprovado", "Cadastros reprovados ficam aqui com o motivo."],
};

// Cores da faixa do topo (fundo escuro). Os cartões logo abaixo trazem os mesmos números por escrito.
const BAR: Record<CustomerStatus, string> = {
  approved: "bg-accent-500", pending: "bg-amber-400", blocked: "bg-navy-400", rejected: "bg-red-400",
};

/** Filtro de busca: nome, contato e e-mail; com números, também documento e telefone. */
function searchFilter(q: string): string | null {
  // Caracteres com significado no filtro da API são trocados por espaço.
  const text = q.replace(/[%,()*"\\_:]/g, " ").trim();
  if (!text) return null;
  const parts = ["legal_name", "trade_name", "contact_name", "email"].map((c) => `${c}.ilike.%${text}%`);
  const doc = normalizeDocument(q).replace(/[^A-Z0-9]/gi, "");
  if (doc.length >= 4 && /\d/.test(doc)) parts.push(`document.ilike.${doc}%`);
  const digits = q.replace(/\D/g, "");
  if (digits.length >= 4) parts.push(`phone.ilike.%${digits}%`);
  return parts.join(",");
}

function initials(name: string) {
  const words = name.split(/\s+/).filter((w) => /^[\p{L}\d]/u.test(w) && !/^(de|da|do|das|dos|e)$/i.test(w));
  return ((words[0]?.[0] ?? "?") + (words[1]?.[0] ?? "")).toUpperCase();
}

function since(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days < 1 ? "há menos de 1 dia" : `há ${days} ${days === 1 ? "dia" : "dias"}`;
}

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("customers.read");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const status = STATUSES.find((s) => s === one("status")) ?? "pending";
  const q = one("q").slice(0, 80);
  const page = Math.max(1, Math.trunc(Number(one("page"))) || 1);
  const canApprove = can(session, "customers.approve");
  const filter = searchFilter(q);
  const supabase = await createClient();

  // Com busca, os cartões contam só o que foi encontrado: mostra em qual situação a loja está.
  const countOf = async (s: CustomerStatus) => {
    let query = supabase.from("customers").select("id", { count: "exact", head: true }).eq("status", s);
    if (filter) query = query.or(filter);
    const { count, error } = await query;
    if (error || count === null) throw new Error(`Falha ao contar clientes: ${error?.message ?? "sem resposta"}`);
    return count;
  };
  let list = supabase.from("customers")
    .select("id, legal_name, trade_name, document, customer_type, contact_name, email, phone, status, status_reason, created_at, tier:customer_tiers(name)")
    .eq("status", status);
  if (filter) list = list.or(filter);

  const [{ data, error }, ...numbers] = await Promise.all([
    list.order("created_at", { ascending: status === "pending" }).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    ...STATUSES.map(countOf),
  ]);
  // PGRST103: página além do fim (ex.: link antigo). Mostra vazio em vez de erro.
  if (error && error.code !== "PGRST103") throw new Error(error.message);

  const customers = data ?? [];
  const counts = Object.fromEntries(STATUSES.map((s, i) => [s, numbers[i]!])) as Record<CustomerStatus, number>;
  const total = numbers.reduce((a, b) => a + b, 0);
  const pages = Math.max(1, Math.ceil(counts[status] / PAGE_SIZE));
  const pageHref = (n: number) => `/admin/clientes?${new URLSearchParams({ status, ...(q && { q }), page: String(n) })}`;
  const plural = (n: number, one: string, many: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;
  const summary = filter
    ? `${plural(total, "resultado", "resultados")} para “${q}”.`
    : counts.pending
      ? `${plural(counts.pending, "cadastro espera", "cadastros esperam")} sua aprovação.`
      : total ? "Todos os cadastros já foram avaliados." : "Lojistas e revendedores que compram com a LIBARA.";
  const [emptyTitle, emptyText] = EMPTY[status];

  return (
    <div className="space-y-5">
      <section className="brand-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
        <FloatingSquares />
        <div className="stagger-list relative">
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Clientes</h1>
          <p className="mt-1.5 text-sm text-navy-100">{summary}</p>
          {!filter && total > 0 && (
            <div aria-hidden className="mt-5 max-w-xl">
              <div className="animate-grow-x flex h-1.5 origin-left gap-1 overflow-hidden rounded-full">
                {(["approved", "pending", "blocked", "rejected"] as const).filter((s) => counts[s]).map((s) => (
                  <span key={s} className={cn("rounded-full transition-[flex-grow] duration-700", BAR[s])} style={{ flexGrow: counts[s] }} />
                ))}
              </div>
            </div>
          )}
          <div className="mt-5 max-w-xl"><SearchBox path="/admin/clientes" params={{ status }} q={q} label="Buscar clientes" placeholder="Nome, telefone ou CNPJ" /></div>
        </div>
      </section>

      <StatusTabs active={status} counts={counts} q={q} />

      {!customers.length ? (
        <Card key={`vazio-${status}-${Boolean(filter)}`} className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <StoreScene className="mx-auto w-52" />
          <div className="stagger-list">
            <h2 className="mt-4 text-lg font-semibold text-navy-950">{filter ? "Nada encontrado nesta situação" : emptyTitle}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">
              {!filter ? emptyText : total ? "A busca encontrou clientes em outra situação. Veja os números nos cartões acima." : "Confira se o nome está certo ou busque pelo telefone."}
            </p>
            {filter
              ? <ButtonLink href={`/admin/clientes?status=${status}`} variant="outline" className="mt-5">Limpar busca</ButtonLink>
              : can(session, "crm.read") && (status === "pending" || status === "approved") &&
                <ButtonLink href="/admin/aquisicao" className="mt-5">Ver lojas em prospecção</ButtonLink>}
          </div>
        </Card>
      ) : (
        <ul key={`${status}-${q}-${page}`} className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
          {customers.map((c) => {
            const name = c.trade_name || c.legal_name;
            const wa = whatsappUrl(c.phone);
            const email = String(c.email);
            const tier = (c.tier as { name: string } | null)?.name;
            return (
              <li key={c.id}>
                <Card className="flex h-full flex-col gap-4 p-4 transition duration-300 hover:shadow-lg has-data-pending:scale-[0.97] has-data-pending:opacity-60 sm:p-5">
                  <div className="flex items-start gap-3.5">
                    <span aria-hidden className="brand-surface relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl font-brand text-base font-semibold text-white">
                      {initials(name)}
                      <span className="absolute -right-1 -top-1 h-3.5 w-3.5 rotate-[-16deg] rounded-[22%] bg-accent-500 ring-2 ring-white" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="break-words font-semibold leading-snug text-navy-950">{name}</h2>
                      {c.trade_name && c.trade_name !== c.legal_name && <p className="break-words text-sm text-neutral-600">{c.legal_name}</p>}
                      <p className="text-sm tabular-nums text-neutral-600">{formatDocument(c.document)}</p>
                      <p className="mt-2 flex flex-wrap gap-1.5">
                        <Badge>{CUSTOMER_TYPE_LABEL[c.customer_type as keyof typeof CUSTOMER_TYPE_LABEL]}</Badge>
                        {tier && <Badge tone="green">{tier}</Badge>}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl bg-neutral-50 p-3">
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="truncate font-medium text-neutral-900">{c.contact_name}</p>
                      <p className="tabular-nums text-neutral-600">{formatPhone(c.phone)}</p>
                    </div>
                    {/* Só abrem o aplicativo: a mensagem é escrita e enviada pela pessoa. */}
                    {wa && <Shortcut href={wa} label={`Abrir WhatsApp de ${name}`}><MessageCircle className="h-[1.125rem] w-[1.125rem]" /></Shortcut>}
                    <Shortcut href={`tel:+55${c.phone.replace(/\D/g, "")}`} label={`Ligar para ${name}`}><Phone className="h-[1.125rem] w-[1.125rem]" /></Shortcut>
                    <Shortcut href={`mailto:${email}`} label={`Escrever e-mail para ${name}`}><Mail className="h-[1.125rem] w-[1.125rem]" /></Shortcut>
                  </div>

                  {c.status_reason && <p className="break-words rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm text-red-800">Motivo: {c.status_reason}</p>}
                  <div className="mt-auto space-y-3">
                    <p className="text-sm text-neutral-600">
                      {status === "pending" ? `Esperando ${since(c.created_at)}` : `Cadastro em ${formatDate(c.created_at)}`}
                    </p>
                    {canApprove && <StatusActions customerId={c.id} status={c.status} name={name} />}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm text-neutral-600">
          {page > 1 && <ButtonLink href={pageHref(page - 1)} variant="outline" size="sm">Anterior</ButtonLink>}
          Página {page} de {pages}
          {page < pages && <ButtonLink href={pageHref(page + 1)} variant="outline" size="sm">Próxima</ButtonLink>}
        </nav>
      )}
    </div>
  );
}

function Shortcut({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <a href={href} aria-label={label} {...(href.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}
      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-neutral-200 bg-white text-navy-950 transition duration-200 hover:-translate-y-0.5 hover:border-accent-600 hover:bg-accent-50 active:scale-90">
      {children}
    </a>
  );
}
