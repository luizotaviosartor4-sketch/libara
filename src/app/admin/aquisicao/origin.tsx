import { Badge, Card } from "@/components/ui";
import { CONTACT_KINDS, LEGAL_BASES, type ContactKind, type LegalBasis } from "@/lib/acquisition";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime } from "@/lib/utils/format";
import { BlockButton } from "./block-button";

type Origin = { source: string | null; obtained_on: string | null; created_at: string | null; legal_basis: string | null; contact_kind: string | null; tags: string[] | null; blocked_at: string | null; alerts_at?: string | null };

/** De onde veio o contato, o que a pessoa autorizou e o pedido de não contatar (LGPD). */
export async function OriginCard({ entity, id, name, data, canEdit }: { entity: "lead" | "supplier_lead"; id: string; name: string; data: Origin; canEdit: boolean }) {
  const supabase = await createClient(), column = entity === "lead" ? "lead_id" : "supplier_lead_id";
  const [consents, captures] = await Promise.all([
    supabase.from("contact_consents").select("id, purpose, granted, origin, note, created_at").eq(column, id).order("id", { ascending: false }).limit(20),
    supabase.from("captures").select("id, created_at, utm_source, utm_medium, utm_campaign, referrer, campaigns(name)").eq(column, id).order("created_at", { ascending: false }).limit(10),
  ]);
  const failed = consents.error ?? captures.error;
  if (failed) throw new Error(failed.message);
  const day = data.obtained_on ? data.obtained_on.split("-").reverse().join("/") : formatDate(data.created_at);
  const basis = LEGAL_BASES[data.legal_basis as LegalBasis];
  const facts: [string, React.ReactNode][] = [
    ["Origem", data.source || "Não informada"], ["Dados obtidos em", day], ["Base legal", basis?.label ?? "Não informada"], ["Este contato é", CONTACT_KINDS[data.contact_kind as ContactKind] ?? "Não informado"],
    ["Etiquetas", data.tags?.length ? <span className="mt-1 flex flex-wrap gap-1.5">{data.tags.map((t) => <Badge key={t}>{t}</Badge>)}</span> : "Nenhuma"],
  ];
  return (
    <Card className="p-5 text-sm">
      <h2 className="text-base font-semibold text-navy-950">Origem e privacidade</h2>
      <dl className="mt-3 space-y-3">{facts.map(([l, v]) => <div key={l}><dt className="text-neutral-600">{l}</dt><dd className="break-words text-neutral-900">{v}</dd></div>)}</dl>
      {captures.data!.length > 0 && (
        <div className="mt-4 border-t border-neutral-100 pt-4">
          <h3 className="font-medium text-neutral-900">Formulários enviados</h3>
          <ul className="mt-2 space-y-2">{captures.data!.map((c) => <li key={c.id} className="break-words text-neutral-700">{formatDateTime(c.created_at)}<br />{c.campaigns?.name ? `Campanha ${c.campaigns.name}` : [c.utm_source, c.utm_medium, c.utm_campaign].filter(Boolean).join(" · ") || (c.referrer ? `Veio de ${c.referrer}` : "Acesso direto")}</li>)}</ul>
        </div>
      )}
      {consents.data!.length > 0 && (
        <div className="mt-4 border-t border-neutral-100 pt-4">
          <h3 className="font-medium text-neutral-900">O que a pessoa autorizou</h3>
          <ul className="mt-2 space-y-2">{consents.data!.map((c) => <li key={c.id} className="break-words text-neutral-700"><span className="font-medium text-neutral-900">{c.purpose === "alerts" ? (c.granted ? "Quer receber oportunidades" : "Não quer oportunidades") : c.granted ? "Aceita contato" : "Não quer contato"}</span><br />{formatDateTime(c.created_at)}{c.note && ` · ${c.note}`}</li>)}</ul>
        </div>
      )}
      {canEdit && <div className="mt-4 border-t border-neutral-100 pt-4"><BlockButton key={String(Boolean(data.blocked_at))} entity={entity} id={id} name={name} blocked={Boolean(data.blocked_at)} /></div>}
    </Card>
  );
}
