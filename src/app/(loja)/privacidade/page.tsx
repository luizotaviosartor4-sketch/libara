import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { PRIVACY_KINDS, type PrivacyKind } from "@/lib/acquisition";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils/format";
import { formatCNPJ } from "@/lib/validation/documents";
import { PrivacyForm } from "./form";

export const metadata: Metadata = { title: "Privacidade", description: "Como a LIBARA usa os seus dados e como pedir para ver, corrigir, apagar ou parar os contatos." };

const SECTIONS: [string, string[]][] = [
  ["Quais dados guardamos", ["Dados da empresa: nome, CNPJ, cidade, segmento e o que ela compra ou vende.", "Dados de contato: nome, telefone, WhatsApp e e-mail de quem fala pela empresa.", "Registro das conversas, propostas e pedidos com a LIBARA.", "De onde a visita veio, quando você preenche um formulário (por exemplo, qual anúncio)."]],
  ["Para que usamos", ["Responder ao seu pedido e apresentar mercadorias que combinem com a sua empresa.", "Negociar, vender, entregar e cumprir obrigações fiscais.", "Medir quais divulgações funcionam, em números somados."]],
  ["Por que podemos usar", ["Com a sua autorização, quando você preenche um formulário.", "Para cumprir um contrato, quando há proposta ou pedido.", "Por interesse legítimo, para apresentar a LIBARA a empresas usando contatos comerciais. Você pode recusar a qualquer momento."]],
  ["Com quem compartilhamos", ["Com empresas que hospedam o sistema e o banco de dados, só para ele funcionar.", "Com transportadora e contabilidade, quando há um pedido.", "A LIBARA não vende seus dados."]],
  ["Por quanto tempo", ["Contatos sem negócio são revisados de tempos em tempos e apagados quando não fazem mais sentido.", "Pedidos e notas ficam pelo prazo que a lei exige.", "Quem pede para não ser contatado fica em uma lista de bloqueio, guardada como código, para o pedido continuar valendo."]],
];

export default async function PrivacyPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ pedido }, setting] = await Promise.all([searchParams, (await createClient()).rpc("public_setting", { p_key: "company" })]);
  const c = (setting.data ?? {}) as Record<string, string | undefined>;
  const start = (typeof pedido === "string" && pedido in PRIVACY_KINDS ? pedido : "opt_out") as PrivacyKind;
  const who = [c.legal_name || c.name || "LIBARA", c.document && `CNPJ ${formatCNPJ(c.document)}`, c.address].filter(Boolean).join(", ");
  const reach = [c.email, c.phone && formatPhone(c.phone)].filter(Boolean).join(" ou ");
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Privacidade" description="Como a LIBARA usa os seus dados e como você decide sobre eles." />
      <PrivacyForm key={start} start={start} />
      <Card className="space-y-6 p-5 text-sm leading-relaxed text-neutral-800 sm:p-7">
        <section><h2 className="text-base font-semibold text-navy-950">Quem é responsável</h2><p className="mt-1.5">{who}.</p></section>
        {SECTIONS.map(([title, items]) => <section key={title}><h2 className="text-base font-semibold text-navy-950">{title}</h2><ul className="mt-1.5 list-disc space-y-1 pl-5 marker:text-accent-600">{items.map((i) => <li key={i}>{i}</li>)}</ul></section>)}
        <section><h2 className="text-base font-semibold text-navy-950">Seus direitos</h2><p className="mt-1.5">Você pode ver, corrigir ou pedir para apagar seus dados e retirar sua autorização. Use o formulário acima{reach && ` ou fale com a LIBARA: ${reach}`}. A resposta sai em até 15 dias. Se não ficar satisfeito, você também pode procurar a Autoridade Nacional de Proteção de Dados (ANPD).</p></section>
      </Card>
    </div>
  );
}
