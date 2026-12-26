"use client";

import { useState, useTransition } from "react";
import { Check, Copy } from "lucide-react";
import { Alert, Button, ButtonLink, Card, Field, Input } from "@/components/ui";
import { cleanValue } from "@/lib/crm/import";
import { CATEGORIES, CITIES, leadNotes, type Prospect } from "@/lib/prospecting/analyze";
import { RatingBadge } from "../badges";
import { importLeadsAction, type ImportResult } from "../importar/actions";
import { prospectAction, type ProspectResult } from "./actions";

export function Prospector({ me }: { me: string }) {
  const [form, setForm] = useState({ category: CATEGORIES[0] as string, city: CITIES[0] as string });
  const [list, setList] = useState<Prospect[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [searching, search] = useTransition();
  const [saving, save] = useTransition();

  function run(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setSaved(null);
    search(async () => {
      const r = await prospectAction(form).catch((): ProspectResult => ({ error: "Sem conexão. Tente de novo." }));
      search(() => { if (r.error) setError(r.error); else { setList(r.list!); setPicked(new Set()); } });
    });
  }
  function approve() {
    setError("");
    const rows = list!.filter((p) => picked.has(p.place.id)).map((p, i) => {
      const phone = cleanValue("phone", p.place.phone ?? "");
      return { line: i + 1, values: {
        company_name: p.place.name, city: p.place.city, state: "SC", segment: p.place.segment, rating: p.rating, notes: leadNotes(p),
        // Só celular entra como WhatsApp; se a loja atende por ele, a pessoa confirma.
        ...(phone.length === 11 ? { whatsapp: phone } : { phone }),
      } };
    });
    save(async () => {
      const r = await importLeadsAction({ rows, source: "Prospecção Google Maps", segment_id: "", owner_id: me }, true).catch((): ImportResult => ({ error: "Sem conexão. Nada foi cadastrado." }));
      save(() => { if (r.error) setError(r.error); else { setSaved(r); setPicked(new Set()); } });
    });
  }
  const toggle = (id: string) => setPicked((old) => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next; });

  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <form onSubmit={run} className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="Tipo de loja" htmlFor="category">
            <Input id="category" list="categories" required minLength={3} maxLength={60} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            <datalist id="categories">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Cidade" htmlFor="city">
            <Input id="city" list="cities" required minLength={3} maxLength={60} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Button disabled={searching}>{searching ? "Pesquisando…" : "Pesquisar"}</Button>
        </form>
        <p className="mt-3 text-xs text-neutral-600">Cada pesquisa traz até 20 lojas e conta no limite da sua conta do Google.</p>
      </Card>

      {error && <Alert tone="error">{error}</Alert>}
      {saved && (
        <Alert tone={saved.imported ? "success" : "warning"} title={saved.imported ? `${saved.ready} ${saved.ready === 1 ? "loja salva" : "lojas salvas"} nos leads` : "Nenhuma loja nova foi salva"}>
          {[...saved.duplicates!, ...saved.problems!].map((i) => <p key={i.line}>{i.name}: {i.reason}</p>)}
          {saved.imported && <ButtonLink href="/admin/aquisicao" variant="outline" size="sm" className="mt-2">Ver leads</ButtonLink>}
        </Alert>
      )}

      {list && !list.length && <Alert>Nenhuma loja encontrada. Tente outro tipo de loja ou cidade.</Alert>}
      {list && list.length > 0 && (
        <>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <caption className="sr-only">Lojas encontradas, da maior para a menor compatibilidade</caption>
              <thead className="border-b border-neutral-200 text-xs text-neutral-600">
                <tr>{["Empresa", "Segmento", "Oportunidade", "Serviço", "Classificação"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {list.map((p) => (
                  <tr key={p.place.id} className="align-top">
                    <td className="px-4 py-3 font-medium"><a href={`#loja-${p.place.id}`} className="text-navy-950 hover:underline">{p.place.name}</a></td>
                    <td className="px-4 py-3 text-neutral-700">{p.place.segment}</td>
                    <td className="px-4 py-3 text-neutral-700">{p.opportunity ?? "Não identificada"}</td>
                    <td className="px-4 py-3 text-neutral-700">{p.service ?? "Nenhum"}</td>
                    <td className="px-4 py-3"><RatingBadge rating={p.rating} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <ul className="grid gap-3 lg:grid-cols-2">
            {list.map((p) => <ProspectCard key={p.place.id} p={p} on={picked.has(p.place.id)} toggle={() => toggle(p.place.id)} />)}
          </ul>
          <p className="text-xs text-neutral-600">Dados das lojas: Google Maps</p>
          {picked.size > 0 && (
            <div className="sticky bottom-20 z-10 flex justify-center lg:bottom-6">
              <Button size="lg" className="shadow-lg" disabled={saving} onClick={approve}>{saving ? "Salvando…" : `Salvar ${picked.size} nos leads`}</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ProspectCard({ p, on, toggle }: { p: Prospect; on: boolean; toggle: () => void }) {
  const [copied, setCopied] = useState(false);
  const facts: [string, React.ReactNode][] = [
    ["Endereço", p.place.address],
    ["Telefone", p.place.phone ?? "Não informado"],
    ["Site", p.site.kind === "none" ? "Não informado" : <a href={p.site.url} target="_blank" rel="noopener noreferrer" className="break-all text-accent-700 hover:underline">{p.site.url}</a>],
    ["Instagram", p.instagram ? <a href={p.instagram} target="_blank" rel="noopener noreferrer" className="break-all text-accent-700 hover:underline">{p.instagram}</a> : "Não encontrado"],
    ["Oportunidade", p.opportunity ?? "Não identificada"],
    ["Serviço", p.service ?? "Nenhum"],
    ["Justificativa", p.why],
    ["Classificação", p.ratingWhy],
    ["Quem decide", "Não identificado nas fontes públicas"],
  ];
  return (
    <li id={`loja-${p.place.id}`} className="scroll-mt-20">
      <Card className="flex h-full flex-col p-5 text-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="break-words text-base font-semibold text-navy-950">{p.place.name}</h2>
            <p className="text-neutral-600">{p.place.city} · {p.place.segment}</p>
          </div>
          <RatingBadge rating={p.rating} />
        </div>
        <dl className="mt-4 space-y-2">
          {facts.map(([k, v]) => <div key={k} className="grid grid-cols-[6.5rem_1fr] gap-2"><dt className="text-neutral-600">{k}</dt><dd className="min-w-0 break-words text-neutral-900">{v}</dd></div>)}
        </dl>
        {p.message && (
          <div className="mt-4 rounded-xl bg-neutral-50 p-3">
            <p className="text-xs font-medium text-neutral-600">Mensagem para revisar</p>
            <p className="mt-1 text-neutral-900">{p.message}</p>
            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => navigator.clipboard.writeText(p.message!).then(() => setCopied(true), () => setCopied(false))}>
              {copied ? <Check aria-hidden className="h-4 w-4" /> : <Copy aria-hidden className="h-4 w-4" />}{copied ? "Copiada" : "Copiar"}
            </Button>
          </div>
        )}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
          <p className="flex flex-wrap gap-3">{p.sources.map((s) => <a key={s.label} href={s.url} target="_blank" rel="noopener noreferrer" className="text-accent-700 hover:underline">{s.label}</a>)}</p>
          <label className="flex cursor-pointer items-center gap-2 font-medium text-navy-950"><input type="checkbox" checked={on} onChange={toggle} className="h-4 w-4 accent-accent-600" />Aprovar</label>
        </div>
      </Card>
    </li>
  );
}
