import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils/format";

// "absolute": o template do layout só vale para os segmentos filhos.
export const metadata: Metadata = { title: { absolute: "Dashboard · LIBARA OS" } };

type CountResult = PromiseLike<{ count: number | null; error: { message: string } | null }>;

/** Contagem real do banco. Se a consulta falhar, mostra erro em vez de um "0" falso. */
async function countOf(query: CountResult): Promise<number> {
  const { count, error } = await query;
  if (error || count === null) throw new Error(`Falha ao contar registros: ${error?.message ?? "sem resposta"}`);
  return count;
}

export default async function DashboardPage() {
  const session = await requireStaff();
  const supabase = await createClient();
  const exact = { count: "exact", head: true } as const;
  const seesCustomers = can(session, "customers.read");
  const manages = can(session, "settings.write");

  const [approved, pending, team, segments, categories, company] = await Promise.all([
    seesCustomers ? countOf(supabase.from("customers").select("id", exact).eq("status", "approved")) : null,
    seesCustomers ? countOf(supabase.from("customers").select("id", exact).eq("status", "pending")) : null,
    countOf(supabase.from("profiles").select("id", exact).eq("kind", "staff").eq("is_active", true)),
    countOf(supabase.from("segments").select("id", exact).eq("active", true)),
    countOf(supabase.from("categories").select("id", exact).eq("active", true)),
    manages ? supabase.from("settings").select("value").eq("key", "company").maybeSingle() : null,
  ]);

  const companyFilled = Boolean((company?.data?.value as { legal_name?: string } | null)?.legal_name);
  const steps = manages
    ? [
        { done: companyFilled, label: "Preencher os dados da empresa", href: "/admin/configuracoes/empresa" },
        { done: segments > 0, label: "Cadastrar os segmentos em que a LIBARA atua", href: "/admin/configuracoes/segmentos" },
        { done: categories > 0, label: "Criar categorias e subcategorias de produtos", href: "/admin/configuracoes/categorias" },
        { done: team > 1, label: "Dar acesso à equipe", href: "/admin/equipe" },
      ]
    : [];
  const pendingSteps = steps.filter((s) => !s.done).length;
  const firstName = session.profile.full_name.split(" ")[0];

  return (
    <div className="space-y-8">
      <PageHeader
        title={firstName ? `Olá, ${firstName}` : "Dashboard"}
        description="Situação atual dos cadastros. Leads, funil e gráficos entram na Fase 2; vendas, na Fase 4."
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {approved !== null && <Stat label="Clientes ativos" value={approved} href="/admin/clientes?status=approved" />}
        {pending !== null && <Stat label="Cadastros para aprovar" value={pending} href="/admin/clientes?status=pending" highlight={pending > 0} />}
        <Stat label="Pessoas na equipe" value={team} href="/admin/equipe" />
        <Stat label="Segmentos ativos" value={segments} href={can(session, "segments.write") ? "/admin/configuracoes/segmentos" : undefined} />
      </div>

      {pendingSteps > 0 && (
        <Card className="p-6">
          <h2 className="font-semibold text-navy-950">Prepare o LIBARA OS</h2>
          <p className="mt-1 text-sm text-neutral-600">
            {steps.length - pendingSteps} de {steps.length} passos concluídos. Os próximos módulos usam estes cadastros.
          </p>
          <ul className="mt-4 divide-y divide-neutral-100">
            {steps.map((s) => (
              <li key={s.href}>
                <Link href={s.href} className="group flex items-center gap-3 py-3 text-sm">
                  <span aria-hidden className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border",
                    s.done ? "border-accent-600 bg-accent-500 text-navy-950" : "border-neutral-300")}>
                    {s.done && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                  <span className={cn("flex-1", s.done ? "text-neutral-500" : "font-medium text-neutral-900 group-hover:underline")}>
                    {s.label}<span className="sr-only">{s.done ? " (concluído)" : " (pendente)"}</span>
                  </span>
                  {!s.done && <ArrowRight aria-hidden className="h-4 w-4 text-neutral-400" />}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function Stat({ label, value, href, highlight }: { label: string; value: number; href?: string; highlight?: boolean }) {
  const body = (
    <Card className={cn("h-full p-4 sm:p-5", href && "transition-colors hover:border-neutral-300", highlight && "border-accent-600")}>
      <p className="text-sm text-neutral-600">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums text-navy-950">{value.toLocaleString("pt-BR")}</p>
    </Card>
  );
  return href ? <Link href={href} className="block h-full rounded-[var(--radius-card)]">{body}</Link> : body;
}
