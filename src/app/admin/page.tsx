import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getIntegrationStatus } from "@/lib/integrations/status";

export const metadata: Metadata = { title: "Visão geral" };

export default async function AdminHome() {
  const session = await requireStaff();
  const supabase = await createClient();

  // Somente contagens reais, e apenas das áreas que o usuário pode ver.
  const counts = await Promise.all([
    can(session, "customers.read")
      ? supabase.from("customers").select("id", { count: "exact", head: true }).eq("status", "pending").then((r: { count: number | null }) => r.count ?? 0)
      : null,
    can(session, "customers.read")
      ? supabase.from("customers").select("id", { count: "exact", head: true }).eq("status", "approved").then((r: { count: number | null }) => r.count ?? 0)
      : null,
    can(session, "products.read")
      ? supabase.from("products").select("id", { count: "exact", head: true }).eq("active", true).then((r: { count: number | null }) => r.count ?? 0)
      : null,
  ]);
  const [pending, approved, products] = counts;
  const integrations = can(session, "settings.write") ? getIntegrationStatus() : [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-navy-950">Visão geral</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Resumo do que precisa de atenção. O dashboard de vendas, faturamento e estoque chega na Etapa 4.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {pending !== null && (
          <Stat label="Cadastros aguardando aprovação" value={pending} href="/admin/clientes?status=pending" highlight={pending > 0} />
        )}
        {approved !== null && <Stat label="Clientes aprovados" value={approved} href="/admin/clientes?status=approved" />}
        {products !== null && <Stat label="Produtos ativos" value={products} href="/admin/produtos" />}
      </div>

      {integrations.length > 0 && (
        <Card className="p-6">
          <h2 className="font-semibold text-navy-950">Integrações</h2>
          <p className="mt-1 text-sm text-neutral-500">Nada é simulado: cada integração funciona só após configurar as credenciais.</p>
          <ul className="mt-4 divide-y divide-neutral-100">
            {integrations.map((i) => (
              <li key={i.key} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span className="font-medium text-neutral-800">{i.label}</span>
                {i.configured ? (
                  <Badge tone="green">Configurada</Badge>
                ) : (
                  <span className="flex items-center gap-2">
                    <code className="text-xs text-neutral-500">{i.missing.join(", ")}</code>
                    <Badge tone="amber">Não configurada · Etapa {i.stage}</Badge>
                  </span>
                )}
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
    <Card className={`p-5 transition-shadow ${href ? "hover:shadow-md" : ""} ${highlight ? "border-accent-200 bg-accent-50/40" : ""}`}>
      <p className="text-sm text-neutral-500">{label}</p>
      <div className="mt-2 flex items-end justify-between">
        <span className="text-3xl font-semibold tabular-nums text-navy-950">{value.toLocaleString("pt-BR")}</span>
        {href && <ArrowRight className="h-4 w-4 text-neutral-400" />}
      </div>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
