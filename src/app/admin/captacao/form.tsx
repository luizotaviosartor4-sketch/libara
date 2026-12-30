"use client";

import { startTransition, useActionState, useState } from "react";
import Link from "next/link";
import { Alert, Button, ButtonLink, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { Fold } from "@/components/ui/fold";
import { IDLE_TIMES } from "@/lib/acquisition";
import { LEAD_SOURCES } from "@/lib/crm/leads";
import { CONDITIONS, EVIDENCE, type Evidence } from "@/lib/lots";
import { UNITS } from "@/lib/products";
import { UF } from "@/lib/validation/uf";
import type { Option } from "../aquisicao/options";
import { OriginFields } from "../aquisicao/origin-fields";
import { saveSupplierLeadAction, type SupplierLeadState } from "./actions";

const list = (o: object): Option[] => Object.entries(o).map(([id, name]) => ({ id, name: name as string }));

/** O que basta para começar. O resto abre em "Mais informações". */
const MAIN = ["company_name", "contact_name", "whatsapp", "city", "state", "products"];

export function SupplierLeadForm({ initial, id, categories, team, tags, sources }: { initial: Record<string, string>; id?: string; categories: Option[]; team: Option[]; tags: string[]; sources: string[] }) {
  const [state, action, pending] = useActionState<SupplierLeadState, FormData>(saveSupplierLeadAction, {});
  const v = state.values ?? initial, err = state.fields ?? {};
  const [evidence, setEvidence] = useState(initial.evidence ?? "unverified");
  const text = (name: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <Input id={name} name={name} defaultValue={v[name] ?? ""} aria-invalid={Boolean(err[name])} {...props} />;
  const select = (name: string, empty: string | null, options: Option[]) => (
    <Select id={name} name={name} defaultValue={v[name] ?? ""} aria-invalid={Boolean(err[name])}>
      {empty !== null && <option value="">{empty}</option>}{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </Select>
  );
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Card className="p-5 sm:p-6">
      <form onSubmit={submit} className="space-y-6" noValidate>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {Object.keys(err).length > 0 && <Alert tone="error">Revise os campos destacados.</Alert>}
        {id && <input type="hidden" name="id" value={id} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome da empresa" htmlFor="company_name" error={err.company_name}>{text("company_name")}</Field>
          <Field label="Com quem falar" htmlFor="contact_name" error={err.contact_name}>{text("contact_name")}</Field>
          <Field label="WhatsApp" htmlFor="whatsapp" error={err.whatsapp}>{text("whatsapp", { type: "tel", placeholder: "(11) 99999-0000" })}</Field>
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-4">
            <Field label="Cidade" htmlFor="city" error={err.city}>{text("city")}</Field>
            <Field label="Estado" htmlFor="state" error={err.state}>{select("state", "UF", UF.map((u) => ({ id: u, name: u })))}</Field>
          </div>
          <Field label="O que ela tem" htmlFor="products" error={err.products} className="sm:col-span-2">{text("products", { maxLength: 500, placeholder: "800 mochilas escolares, 3 modelos" })}</Field>
        </div>
        <Fold title="Mais informações" note="Opcional: CNPJ, detalhes do estoque, origem e observações" open={Boolean(id) || Object.keys(err).some((k) => !MAIN.includes(k))}>
          <div className="space-y-8 border-t border-neutral-100 pt-5">
            <section className="space-y-4">
              <h2 className="font-semibold text-navy-950">CNPJ e outros contatos</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="CNPJ" htmlFor="document" error={err.document}>{text("document", { inputMode: "numeric", placeholder: "00.000.000/0000-00", autoComplete: "off" })}</Field>
                <Field label="Telefone" htmlFor="phone" error={err.phone}>{text("phone", { type: "tel" })}</Field>
                <Field label="E-mail" htmlFor="email" error={err.email}>{text("email", { type: "email" })}</Field>
              </div>
            </section>
            <section className="space-y-4">
              <div><h2 className="font-semibold text-navy-950">Detalhes do estoque</h2><p className="text-sm text-neutral-600">O perfil da empresa não prova que ela tenha estoque parado. Marque o que já se sabe.</p></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Categoria" htmlFor="category_id" error={err.category_id}>{select("category_id", "Não informada", categories)}</Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Quantidade" htmlFor="quantity" error={err.quantity}>{text("quantity", { inputMode: "decimal" })}</Field>
                  <Field label="Unidade" htmlFor="unit" error={err.unit}>{select("unit", null, UNITS.map(([u, n]) => ({ id: u, name: n })))}</Field>
                </div>
                <Field label="Valor desejado pelo total (R$)" htmlFor="asked_value" error={err.asked_value}>{text("asked_value", { inputMode: "decimal", placeholder: "20.000,00" })}</Field>
                <Field label="Condição" htmlFor="condition" error={err.condition}>{select("condition", "Não informada", list(CONDITIONS))}</Field>
                <Field label="Parado há quanto tempo" htmlFor="idle_time" error={err.idle_time}>{select("idle_time", "Não informado", list(IDLE_TIMES))}</Field>
                <Field label="Onde não pode ser vendido" htmlFor="resale_note" error={err.resale_note} className="sm:col-span-2">{text("resale_note", { maxLength: 300, placeholder: "Não vender em marketplace nem em Caxias do Sul" })}</Field>
                <Field label="Situação do estoque" htmlFor="evidence" error={err.evidence} hint={EVIDENCE[evidence as Evidence]?.hint}>
                  <Select id="evidence" name="evidence" value={evidence} onChange={(e) => setEvidence(e.target.value)}>{Object.entries(EVIDENCE).map(([k, e]) => <option key={k} value={k}>{e.label}</option>)}</Select>
                </Field>
                <Field label={evidence === "confirmed" ? "Como foi confirmado" : "O que se sabe até agora"} htmlFor="evidence_note" error={err.evidence_note} className="sm:col-span-2">{text("evidence_note", { maxLength: 500, placeholder: "Fotos e relatório recebidos por WhatsApp" })}</Field>
              </div>
            </section>
            <section className="space-y-4">
              <h2 className="font-semibold text-navy-950">Origem e acompanhamento</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Origem" htmlFor="source" error={err.source}>{text("source", { list: "lead-sources", placeholder: "Indicação, feira, Google…" })}</Field>
                <datalist id="lead-sources">{[...new Set([...sources, ...LEAD_SOURCES])].map((s) => <option key={s} value={s} />)}</datalist>
                <Field label="Responsável" htmlFor="owner_id" error={err.owner_id}>{select("owner_id", "Sem responsável", team)}</Field>
                {!id && <Field label="Primeiro contato agendado para" htmlFor="next_contact_at" error={err.next_contact_at} hint="Opcional. Horário de Brasília.">{text("next_contact_at", { type: "datetime-local" })}</Field>}
                <OriginFields v={v} err={err} tags={tags} />
                <Field label="Observações" htmlFor="notes" error={err.notes} className="sm:col-span-2"><textarea id="notes" name="notes" rows={3} defaultValue={v.notes ?? ""} className={inputClass} aria-invalid={Boolean(err.notes)} /></Field>
              </div>
            </section>
          </div>
        </Fold>
        {state.duplicate && (
          <Alert tone="warning" title="Esta empresa já parece estar cadastrada">
            <Link href={`/admin/captacao/${state.duplicate.id}`} target="_blank" className="font-medium underline">{state.duplicate.name}</Link>{" "}usa o mesmo telefone ou CNPJ.
            <label className="mt-2 flex items-center gap-2"><input type="checkbox" name="confirm_duplicate" value="yes" className="h-4 w-4" /> É outra empresa, cadastrar mesmo assim</label>
          </Alert>
        )}
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending}>{pending ? "Salvando…" : id ? "Salvar alterações" : "Cadastrar"}</Button>
          <ButtonLink href={id ? `/admin/captacao/${id}` : "/admin/captacao"} variant="ghost">Cancelar</ButtonLink>
        </div>
      </form>
    </Card>
  );
}
