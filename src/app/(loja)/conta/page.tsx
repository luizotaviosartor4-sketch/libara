import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { SignOutButton } from "@/components/layout/user-menu";
import { Alert, Badge, Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { requireCustomer } from "@/lib/auth/session";
import { addressLines } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";
import { formatDocument } from "@/lib/validation/documents";
import { CUSTOMER_STATUS_LABEL, CUSTOMER_TYPE_LABEL, formatBRL, formatDate, formatPhone } from "@/lib/utils/format";
import { Addresses } from "./addresses";

export const metadata: Metadata = { title: "Minha conta", robots: { index: false } };

export default async function AccountPage() {
  const session = await requireCustomer();
  const supabase = await createClient();

  // RLS garante que só a empresa do usuário é retornada.
  const [{ data: cRaw }, { data: addresses }, { data: minOrder }] = await Promise.all([
    supabase
      .from("customers")
      .select("*, tier:customer_tiers(name, discount_percent, payment_terms_days, min_order_amount)")
      .single(),
    supabase.from("customer_addresses").select("*").order("is_default_shipping", { ascending: false }),
    supabase.rpc("my_min_order_amount"),
  ]);

  const c = cRaw as unknown as CustomerFull | null;
  if (!c) return <Alert tone="error">Não foi possível carregar os dados da sua empresa.</Alert>;
  const status = c.status as keyof typeof CUSTOMER_STATUS_LABEL;

  return (
    <div className="space-y-5">
      <PageHeader title={c.trade_name || c.legal_name} description={`Olá, ${session.profile.full_name.split(" ")[0]}. Estes são os dados da sua empresa.`} />

      {status === "pending" && (
        <Alert tone="info" title="Cadastro em análise">
          Nossa equipe está verificando os dados da sua empresa. Você será avisado assim que for aprovado e
          poderá ver preços e fazer pedidos.
        </Alert>
      )}
      {status === "blocked" && (
        <Alert tone="error" title="Conta bloqueada">
          {c.status_reason ? `Motivo: ${c.status_reason}. ` : ""}Entre em contato com a equipe comercial da LIBARA.
        </Alert>
      )}
      {status === "rejected" && (
        <Alert tone="warning" title="Cadastro não aprovado">
          {c.status_reason ? `Motivo: ${c.status_reason}. ` : ""}Fale com a equipe LIBARA para revisar seu cadastro.
        </Alert>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-start justify-between gap-4">
            <h2 className="font-semibold text-navy-950">Dados da empresa</h2>
            <Badge tone={status === "approved" ? "green" : status === "pending" ? "amber" : "red"}>
              {CUSTOMER_STATUS_LABEL[status]}
            </Badge>
          </div>
          <dl className="mt-5 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
            <Item label={c.person_type === "PJ" ? "Razão social" : "Nome"} value={c.legal_name} />
            <Item label={c.person_type === "PJ" ? "CNPJ" : "CPF"} value={formatDocument(c.document)} />
            <Item label="Perfil" value={CUSTOMER_TYPE_LABEL[c.customer_type as keyof typeof CUSTOMER_TYPE_LABEL]} />
            <Item label="Inscrição estadual" value={c.state_registration || "—"} />
            <Item label="Responsável" value={c.contact_name} />
            <Item label="Telefone" value={formatPhone(c.phone)} />
            <Item label="E-mail" value={c.email} />
            <Item label="Cliente desde" value={formatDate(c.created_at)} />
          </dl>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold text-navy-950">Condições comerciais</h2>
          {status === "approved" && c.tier ? (
            <dl className="mt-5 space-y-4 text-sm">
              <Item label="Nível" value={c.tier.name} />
              {Number(c.tier.discount_percent) > 0 && <Item label="Desconto do nível" value={`${Number(c.tier.discount_percent).toLocaleString("pt-BR")}%`} />}
              <Item label="Pedido mínimo" value={Number(minOrder) > 0 ? formatBRL(Number(minOrder)) : "Sem mínimo"} />
              <Item label="Prazo de pagamento" value={c.tier.payment_terms_days ? `${c.tier.payment_terms_days} dias` : "À vista"} />
            </dl>
          ) : (
            <p className="mt-4 text-sm text-neutral-600">Disponíveis após a aprovação do cadastro.</p>
          )}
        </Card>
      </div>

      <Addresses recipient={c.trade_name || c.legal_name} items={(addresses ?? []).map((a) => ({ id: a.id, main: a.is_default_shipping, recipient: a.recipient, lines: addressLines(a) }))} />

      <Card className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
        <Link href="/redefinir-senha" className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100"><KeyRound aria-hidden className="h-4 w-4" />Trocar minha senha</Link>
        <SignOutButton />
      </Card>
    </div>
  );
}

type CustomerFull = {
  legal_name: string; trade_name: string | null; document: string; person_type: "PF" | "PJ";
  customer_type: string; state_registration: string | null; contact_name: string; phone: string;
  email: string; created_at: string; status: string; status_reason: string | null;
  tier: { name: string; discount_percent: number; payment_terms_days: number; min_order_amount: number | null } | null;
};

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-neutral-600">{label}</dt>
      <dd className="mt-0.5 font-medium text-neutral-900">{value}</dd>
    </div>
  );
}
