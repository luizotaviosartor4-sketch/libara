import type { Metadata } from "next";
import { Alert, Badge, Card } from "@/components/ui";
import { requireCustomer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDocument } from "@/lib/validation/documents";
import { CUSTOMER_STATUS_LABEL, CUSTOMER_TYPE_LABEL, formatBRL, formatCEP, formatDate, formatPhone } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Minha conta" };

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
    <div className="space-y-8">
      <div>
        <p className="text-sm text-neutral-500">Olá, {session.profile.full_name.split(" ")[0]}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy-950">{c.trade_name || c.legal_name}</h1>
      </div>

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

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2">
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

        <Card className="p-6">
          <h2 className="font-semibold text-navy-950">Condições comerciais</h2>
          {status === "approved" && c.tier ? (
            <dl className="mt-5 space-y-4 text-sm">
              <Item label="Nível" value={c.tier.name} />
              <Item label="Desconto do nível" value={`${Number(c.tier.discount_percent).toLocaleString("pt-BR")}%`} />
              <Item label="Pedido mínimo" value={Number(minOrder) > 0 ? formatBRL(Number(minOrder)) : "Sem mínimo"} />
              <Item label="Prazo de pagamento" value={c.tier.payment_terms_days ? `${c.tier.payment_terms_days} dias` : "À vista"} />
            </dl>
          ) : (
            <p className="mt-4 text-sm text-neutral-500">Disponíveis após a aprovação do cadastro.</p>
          )}
        </Card>
      </div>

      <Card className="p-6">
        <h2 className="font-semibold text-navy-950">Endereços</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {((addresses ?? []) as Address[]).map((a) => (
            <div key={a.id} className="rounded-lg border border-neutral-200 p-4 text-sm text-neutral-700">
              <div className="mb-2 flex items-center gap-2">
                <span className="font-medium text-neutral-900">{a.label}</span>
                {a.is_default_shipping && <Badge tone="blue">Entrega padrão</Badge>}
              </div>
              <p>{a.street}, {a.number}{a.complement ? ` — ${a.complement}` : ""}</p>
              <p>{a.district} · {a.city}/{a.state}</p>
              <p>CEP {formatCEP(a.zip_code)}</p>
            </div>
          ))}
          {!addresses?.length && <p className="text-sm text-neutral-500">Nenhum endereço cadastrado.</p>}
        </div>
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

type Address = {
  id: string; label: string; street: string; number: string; complement: string | null;
  district: string; city: string; state: string; zip_code: string; is_default_shipping: boolean;
};

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-neutral-500">{label}</dt>
      <dd className="mt-0.5 font-medium text-neutral-900">{value}</dd>
    </div>
  );
}
