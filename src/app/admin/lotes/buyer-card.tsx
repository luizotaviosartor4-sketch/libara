import Link from "next/link";
import { Badge, buttonClass, ButtonLink, Card } from "@/components/ui";
import { CONDITIONS, type Condition } from "@/lib/lots";
import { CHANNELS, type Channel } from "@/lib/match/match";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDate } from "@/lib/utils/format";

/** Ficha da loja: o que ela procura e o atalho para os lotes que combinam. */
export async function BuyerCard({ target, id, canEdit }: { target: "lead" | "cliente"; id: string; canEdit: boolean }) {
  const supabase = await createClient();
  const [profile, categories] = await Promise.all([
    supabase.from("v_buyers").select("*").eq(target === "lead" ? "lead_id" : "customer_id", id).maybeSingle(),
    supabase.from("categories").select("id, name"),
  ]);
  const failed = profile.error ?? categories.error;
  if (failed) throw new Error(failed.message);
  const b = profile.data, edit = `/admin/lotes/perfil?${target}=${id}`;
  const name = new Map(categories.data!.map((c) => [c.id, c.name]));
  const facts: [string, React.ReactNode][] = !b ? [] : ([
    ["Compra", b.category_ids!.map((c) => name.get(c)).filter(Boolean).join(", ")],
    ["Investe por compra", b.budget !== null && `Até ${formatBRL(b.budget)}`],
    ["Quantidade mínima", b.min_quantity !== null && `${b.min_quantity.toLocaleString("pt-BR")} unidades`],
    ["Aceita", b.conditions!.map((c) => CONDITIONS[c as Condition]).join(", ")],
    ["Compra de", b.states!.join(", ")],
    ["Vende em", b.channels!.map((c) => CHANNELS[c as Channel]).join(", ")],
    ["Quer que sobre", b.target_margin_pct !== null && `${b.target_margin_pct.toLocaleString("pt-BR")}% por venda`],
    ["Quer vender em", b.max_turnover_days !== null && `Até ${b.max_turnover_days} dias`],
    ["Frete", b.freight === "supplier" ? "Quer incluso" : b.freight === "any" ? "Aceita pagar" : null],
    ["Pagamento", b.payment_terms], ["Observações", b.notes],
  ] as [string, React.ReactNode][]).filter(([, v]) => v);
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold text-navy-950">O que a loja procura</h2>
        {b && canEdit && <Link href={edit} className={buttonClass("outline", "sm")}>Editar</Link>}
      </div>
      {!b ? (
        <>
          <p className="mt-1 text-sm text-neutral-600">Preencha para o sistema mostrar os lotes que combinam com ela.</p>
          {canEdit && <ButtonLink href={edit} className="mt-4">Preencher perfil</ButtonLink>}
        </>
      ) : (
        <>
          {!b.looking && <p className="mt-2"><Badge tone="amber">Não está comprando agora</Badge></p>}
          {facts.length ? (
            <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {facts.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-neutral-600">{label}</dt><dd className="whitespace-pre-line break-words text-neutral-900">{value}</dd></div>)}
            </dl>
          ) : <p className="mt-2 text-sm text-neutral-600">O perfil está em branco.</p>}
          <p className="mt-3 text-xs text-neutral-600">Informado pela loja. Atualizado em {formatDate(b.updated_at!)}.</p>
          {b.available && <ButtonLink href={`/admin/lotes/combinar?${target}=${id}`} className="mt-4">Ver lotes que combinam</ButtonLink>}
        </>
      )}
    </Card>
  );
}
