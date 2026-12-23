"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { Check } from "lucide-react";
import { Alert, Button, ButtonLink, Card, Field, Input, inputClass, Select } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { cn } from "@/lib/utils/format";
import { UF } from "@/lib/validation/uf";
import type { Option } from "../aquisicao/options";
import { saveSupplierAction } from "./actions";

export function SupplierForm({ id, initial = {}, chosen = [], segments, back }: {
  id?: string; initial?: Record<string, string>; chosen?: string[]; segments: Option[]; back: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveSupplierAction, {});
  const err = state.fields ?? {};
  const text = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> & { hint?: string; wide?: boolean } = {}) => {
    const { hint, wide, ...rest } = props;
    return <Field label={label} htmlFor={name} error={err[name]} hint={hint} className={wide ? "sm:col-span-2" : undefined}><Input id={name} name={name} defaultValue={initial[name]} aria-invalid={Boolean(err[name])} {...rest} /></Field>;
  };
  const area = (name: string, label: string, placeholder: string, max = 2000) => (
    <Field label={label} htmlFor={name} error={err[name]} className="sm:col-span-2">
      <textarea id={name} name={name} rows={3} maxLength={max} defaultValue={initial[name]} placeholder={placeholder} aria-invalid={Boolean(err[name])} className={inputClass} />
    </Field>
  );
  // Envio manual: com action={...} o React reiniciaria os campos quando há erro.
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {Object.keys(err).length > 0 && <Alert tone="error">Revise os campos destacados.</Alert>}
      {id && <input type="hidden" name="id" value={id} />}
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Empresa e contato</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {text("legal_name", "Empresa (obrigatório)", { maxLength: 200, placeholder: "Razão social ou nome" })}
          {text("trade_name", "Nome fantasia", { maxLength: 200 })}
          {text("document", "CNPJ ou CPF", { hint: "Opcional.", autoComplete: "off" })}
          {text("contact_name", "Nome do contato", { maxLength: 120 })}
          {text("whatsapp", "WhatsApp", { type: "tel", placeholder: "(11) 98765-4321" })}
          {text("phone", "Telefone", { type: "tel" })}
          {text("email", "E-mail", { type: "email" })}
          {text("website", "Site ou rede social", { placeholder: "loja.com.br ou @loja", autoCapitalize: "none" })}
          {text("city", "Cidade", { maxLength: 100 })}
          <Field label="Estado" htmlFor="state" error={err.state}>
            <Select id="state" name="state" defaultValue={initial.state ?? ""}><option value="">Não informado</option>{UF.map((u) => <option key={u} value={u}>{u}</option>)}</Select>
          </Field>
        </div>
      </Card>
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">O que ele fornece</h2>
        <fieldset className="mt-4">
          <legend className="text-sm font-medium text-neutral-700">Segmentos atendidos</legend>
          {segments.length ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {segments.map((s) => (
                <label key={s.id} className="group cursor-pointer select-none">
                  <input type="checkbox" name="segments" value={s.id} defaultChecked={chosen.includes(s.id)} className="peer sr-only" />
                  <span className={cn("flex min-h-10 items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition duration-200 active:scale-95",
                    "peer-checked:border-navy-950 peer-checked:bg-navy-950 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-500")}>
                    <Check aria-hidden className="-ml-1 hidden h-4 w-4 text-accent-500 group-has-checked:block group-has-checked:animate-pop" />{s.name}
                  </span>
                </label>
              ))}
            </div>
          ) : <p className="mt-1 text-sm text-neutral-600">Nenhum segmento cadastrado. <Link href="/admin/configuracoes/segmentos" className="font-medium text-accent-700 hover:underline">Cadastrar segmentos</Link></p>}
        </fieldset>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">{area("products_available", "Produtos disponíveis", "Tênis, sandálias e bolsas femininas")}</div>
      </Card>
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Condições comerciais</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {text("payment_terms", "Forma e prazo de pagamento", { maxLength: 200, placeholder: "Boleto 30/60/90" })}
          {text("lead_time_days", "Prazo de entrega (dias)", { inputMode: "numeric", maxLength: 3, placeholder: "7" })}
          {area("commercial_conditions", "Condições", "Pedido mínimo, frete, descontos por volume")}
          {area("notes", "Observações", "Só a equipe vê")}
        </div>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Button size="lg" disabled={pending}>{pending ? "Salvando…" : id ? "Salvar alterações" : "Cadastrar fornecedor"}</Button>
        <ButtonLink href={back} size="lg" variant="ghost">Cancelar</ButtonLink>
      </div>
    </form>
  );
}
