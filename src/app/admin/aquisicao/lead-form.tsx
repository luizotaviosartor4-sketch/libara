"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Alert, Button, ButtonLink, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { Fold } from "@/components/ui/fold";
import { LEAD_RATING_LABEL, LEAD_RATINGS, LEAD_SOURCES } from "@/lib/crm/leads";
import { UF } from "@/lib/validation/uf";
import { createLeadAction, updateLeadAction, type LeadFormState } from "./actions";
import type { Option } from "./options";
import { OriginFields } from "./origin-fields";

/** O que basta para começar a trabalhar a loja. O resto abre em "Mais informações". */
const MAIN = ["company_name", "contact_name", "whatsapp", "city", "state"];

export function LeadForm({ initial, id, segments, team, tags, sources }: {
  initial: Record<string, string>; id?: string; segments: Option[]; team: Option[]; tags: string[]; sources: string[];
}) {
  const [state, action, pending] = useActionState<LeadFormState, FormData>(id ? updateLeadAction : createLeadAction, {});
  const v = state.values ?? initial;
  const err = state.fields ?? {};
  // Campos de texto e listas; a "key" das listas mantém a escolha quando há erro.
  const text = (name: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Input id={name} name={name} defaultValue={v[name] ?? ""} aria-invalid={Boolean(err[name])} {...props} />
  );
  const list = (name: string, empty: string, options: Option[]) => (
    <Select id={name} name={name} key={`${name}-${v[name] ?? ""}`} defaultValue={v[name] ?? ""} aria-invalid={Boolean(err[name])}>
      <option value="">{empty}</option>
      {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </Select>
  );

  return (
    <Card className="p-5 sm:p-6">
      <form action={action} className="space-y-6" noValidate>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {Object.keys(err).length > 0 && <Alert tone="error">Revise os campos destacados.</Alert>}
        {id && <input type="hidden" name="id" value={id} />}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome da loja" htmlFor="company_name" error={err.company_name}>{text("company_name", { required: true })}</Field>
          <Field label="Responsável pela compra" htmlFor="contact_name" error={err.contact_name}>{text("contact_name")}</Field>
          <Field label="WhatsApp" htmlFor="whatsapp" error={err.whatsapp}>{text("whatsapp", { type: "tel", placeholder: "(11) 99999-0000" })}</Field>
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-4">
            <Field label="Cidade" htmlFor="city" error={err.city}>{text("city")}</Field>
            <Field label="Estado" htmlFor="state" error={err.state}>{list("state", "UF", UF.map((u) => ({ id: u, name: u })))}</Field>
          </div>
        </div>

        <Fold title="Mais informações" note="Opcional: CNPJ, perfil de compra, origem e observações" open={Boolean(id) || Object.keys(err).some((k) => !MAIN.includes(k))}>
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
              <h2 className="font-semibold text-navy-950">Perfil de compra</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Segmento" htmlFor="segment_id" error={err.segment_id}
                  hint={segments.length ? undefined : "Nenhum segmento cadastrado. Crie em Configurações → Segmentos."}>
                  {list("segment_id", "Não informado", segments)}
                </Field>
                <Field label="Classificação" htmlFor="rating" error={err.rating}>
                  {list("rating", "Sem classificação", LEAD_RATINGS.map((r) => ({ id: r, name: LEAD_RATING_LABEL[r] })))}
                </Field>
                <Field label="Produtos comercializados" htmlFor="products_sold" error={err.products_sold} className="sm:col-span-2">{text("products_sold")}</Field>
                <Field label="Potencial de compra por mês (R$)" htmlFor="purchase_potential" error={err.purchase_potential}>
                  {text("purchase_potential", { inputMode: "decimal", placeholder: "5.000,00" })}
                </Field>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-semibold text-navy-950">Prospecção</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Origem" htmlFor="source" error={err.source}>{text("source", { list: "lead-sources", placeholder: "Indicação, visita, Instagram…" })}</Field>
                <datalist id="lead-sources">{[...new Set([...sources, ...LEAD_SOURCES])].map((s) => <option key={s} value={s} />)}</datalist>
                <Field label="Responsável" htmlFor="owner_id" error={err.owner_id}>{list("owner_id", "Sem responsável", team)}</Field>
                {!id && (
                  <Field label="Primeiro contato agendado para" htmlFor="next_contact_at" error={err.next_contact_at} hint="Opcional. Horário de Brasília.">
                    {text("next_contact_at", { type: "datetime-local" })}
                  </Field>
                )}
                <OriginFields v={v} err={err} tags={tags} />
                <Field label="Observações" htmlFor="notes" error={err.notes} className="sm:col-span-2">
                  <textarea id="notes" name="notes" rows={3} defaultValue={v.notes ?? ""} className={inputClass} aria-invalid={Boolean(err.notes)} />
                </Field>
              </div>
            </section>
          </div>
        </Fold>

        {state.duplicate && (
          <Alert tone="warning" title="Esta loja já parece estar em outro lead">
            <Link href={`/admin/aquisicao/${state.duplicate.id}`} target="_blank" className="font-medium underline">{state.duplicate.name}</Link>
            {" "}usa o mesmo telefone ou CNPJ.
            <label className="mt-2 flex items-center gap-2">
              <input type="checkbox" name="confirm_duplicate" value="yes" className="h-4 w-4" /> É outra loja, cadastrar mesmo assim
            </label>
          </Alert>
        )}
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending}>{pending ? "Salvando…" : id ? "Salvar alterações" : "Cadastrar lead"}</Button>
          <ButtonLink href={id ? `/admin/aquisicao/${id}` : "/admin/aquisicao"} variant="ghost">Cancelar</ButtonLink>
        </div>
      </form>
    </Card>
  );
}
