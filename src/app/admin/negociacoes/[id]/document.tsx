import { Logo } from "@/components/ui";
import { formatPercent, formatQty } from "@/lib/products";
import { dayText, lineTotal } from "@/lib/proposals";
import { formatDocument } from "@/lib/validation/documents";
import { formatBRL, formatDate, formatPhone } from "@/lib/utils/format";

export type DocumentItem = { id: string; name: string; sku: string; unit: string; quantity: number; price: number; list: number; /** regra de revenda */ rule?: string | null };
type Proposal = { number: string; party: string; contact: string | null; document: string | null; phone: string | null; draft: boolean; date: string; validUntil: string | null; items: DocumentItem[];
  discount: number; listTotal: number; itemsTotal: number; shipping: number; total: number; payment: string | null; delivery: string | null; conditions: string | null };

/** Folha da proposta ou do pedido: só aparece ao imprimir ou salvar em PDF. "receipt" traz a linha de assinatura da entrega. */
export function ProposalDocument({ p, company, title = `Proposta ${p.number}`, receipt }: { p: Proposal; company: Record<string, string | undefined>; title?: string; receipt?: boolean }) {
  const terms = [["Pagamento", p.payment], ["Entrega", p.delivery], ["Observações", p.conditions]].filter((t): t is [string, string] => Boolean(t[1]));
  const contacts = [company.document && formatDocument(company.document), company.phone && formatPhone(company.phone), company.email, company.address].filter(Boolean);
  return (
    <article className="hidden text-[11pt] leading-snug text-neutral-900 print:block">
      <header className="flex items-start justify-between gap-8 border-b-2 border-navy-950 pb-5">
        <div><Logo className="block" /><p className="mt-3 text-[9pt] text-neutral-700">{company.legal_name || company.name || "LIBARA"}{contacts.map((c) => <span key={c} className="block">{c}</span>)}</p></div>
        <div className="text-right"><p className="text-[18pt] font-bold text-navy-950">{title}</p>{p.draft && <p className="font-semibold text-red-700">Rascunho, ainda sem validade</p>}
          <p className="text-[9pt] text-neutral-700">{formatDate(p.date)}{p.validUntil && <span className="block">Válida até {dayText(p.validUntil)}</span>}</p></div>
      </header>
      <section className="mt-5"><p className="text-[9pt] text-neutral-700">Para</p><p className="text-[13pt] font-semibold text-navy-950">{p.party}</p>
        <p className="text-[9pt] text-neutral-700">{[p.document && formatDocument(p.document), p.contact, p.phone && formatPhone(p.phone)].filter(Boolean).join(" · ")}</p></section>
      <table className="mt-5 w-full border-collapse text-[10pt]">
        <thead><tr className="border-b border-neutral-400 text-left text-[9pt] text-neutral-700"><th className="py-2 pr-3 font-medium">Produto</th><th className="px-3 text-right font-medium">Quantidade</th><th className="px-3 text-right font-medium">Preço</th><th className="pl-3 text-right font-medium">Total</th></tr></thead>
        <tbody>
          {p.items.map((i) => (
            <tr key={i.id} className="break-inside-avoid border-b border-neutral-200 align-top">
              <td className="py-2 pr-3"><span className="font-medium">{i.name}</span><span className="block text-[8.5pt] text-neutral-600">{i.sku}</span>{i.rule && <span className="mt-0.5 block text-[8.5pt]">Regra de revenda: {i.rule}</span>}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatQty(i.quantity, i.unit)}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{i.list > i.price && <s className="mr-1.5 text-neutral-500">{formatBRL(i.list)}</s>}{formatBRL(i.price)}</td>
              <td className="whitespace-nowrap py-2 pl-3 text-right font-medium tabular-nums">{formatBRL(lineTotal(i.price, i.quantity))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="ml-auto mt-4 w-64 space-y-1 break-inside-avoid">
        {p.listTotal > p.itemsTotal && <div className="flex justify-between"><dt>Desconto de {formatPercent(p.discount)}</dt><dd className="tabular-nums">−{formatBRL(p.listTotal - p.itemsTotal)}</dd></div>}
        {p.shipping > 0 && <div className="flex justify-between"><dt>Frete</dt><dd className="tabular-nums">{formatBRL(p.shipping)}</dd></div>}
        <div className="flex justify-between border-t border-neutral-400 pt-2 text-[13pt] font-bold text-navy-950"><dt>Total</dt><dd className="tabular-nums">{formatBRL(p.total)}</dd></div>
      </dl>
      {terms.length > 0 && <dl className="mt-6 space-y-2.5">{terms.map(([label, value]) => <div key={label} className="break-inside-avoid"><dt className="text-[9pt] text-neutral-700">{label}</dt><dd className="whitespace-pre-line break-words">{value}</dd></div>)}</dl>}
      {receipt && <div className="mt-16 grid break-inside-avoid grid-cols-[2fr_1fr] gap-8 text-[9pt] text-neutral-700">{["Recebido por (nome e assinatura)", "Data"].map((l) => <p key={l} className="border-t border-neutral-500 pt-1.5">{l}</p>)}</div>}
    </article>
  );
}
