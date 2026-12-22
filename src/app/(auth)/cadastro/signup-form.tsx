"use client";

import { useActionState, useState } from "react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { formatCEP, formatPhone } from "@/lib/utils/format";
import { formatCNPJ, formatCPF, isValidCNPJ, isValidCPF } from "@/lib/validation/documents";
import { UF } from "@/lib/validation/schemas";
import { signUpAction, type FormState } from "../actions";

type Values = Record<string, unknown> & { address?: Record<string, string> };

export function SignupForm({ segments }: { segments: string[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signUpAction, {});
  const v = (state.values ?? {}) as Values;
  const err = state.fields ?? {};

  const [personType, setPersonType] = useState<"PJ" | "PF">((v.person_type as "PJ" | "PF") ?? "PJ");
  const [doc, setDoc] = useState<string>((v.document as string) ?? "");
  const [phone, setPhone] = useState<string>((v.phone as string) ?? "");
  const [addr, setAddr] = useState<Record<string, string>>(v.address ?? {});
  const [cepStatus, setCepStatus] = useState<"idle" | "loading" | "notfound">("idle");

  const docValid = doc.length === 0 ? null : personType === "PJ" ? isValidCNPJ(doc) : isValidCPF(doc);

  async function lookupCep(cep: string) {
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) return;
    setCepStatus("loading");
    try {
      // ViaCEP: serviço público gratuito de consulta de CEP. Se falhar, o usuário digita.
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await res.json();
      if (data.erro) return setCepStatus("notfound");
      setAddr((a) => ({
        ...a,
        street: data.logradouro || a.street || "",
        district: data.bairro || a.district || "",
        city: data.localidade || a.city || "",
        state: data.uf || a.state || "",
      }));
      setCepStatus("idle");
    } catch {
      setCepStatus("idle");
    }
  }

  const field = (name: string) => ({
    id: name,
    name,
    "aria-invalid": Boolean(err[name]),
    "aria-describedby": err[name] ? `${name}-error` : undefined,
  });

  return (
    <form action={action} className="mt-8 space-y-8" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}

      <Section title="Empresa">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Perfil" htmlFor="customer_type" error={err.customer_type}>
            <Select {...field("customer_type")} defaultValue={(v.customer_type as string) ?? "retailer"}>
              <option value="retailer">Lojista</option>
              <option value="reseller">Revendedor</option>
              <option value="company">Empresa (uso próprio)</option>
            </Select>
          </Field>
          <Field label="Tipo de pessoa" htmlFor="person_type">
            <Select {...field("person_type")} value={personType}
              onChange={(e) => { setPersonType(e.target.value as "PJ" | "PF"); setDoc(""); }}>
              <option value="PJ">Pessoa jurídica (CNPJ)</option>
              <option value="PF">Pessoa física (CPF)</option>
            </Select>
          </Field>
          <Field label={personType === "PJ" ? "CNPJ" : "CPF"} htmlFor="document"
            error={err.document ?? (docValid === false && doc.length >= (personType === "PJ" ? 18 : 14) ? `${personType === "PJ" ? "CNPJ" : "CPF"} inválido` : undefined)}
            hint={personType === "PJ" ? "Aceita o novo CNPJ alfanumérico" : undefined}>
            <Input {...field("document")} required inputMode={personType === "PF" ? "numeric" : "text"}
              value={doc} onChange={(e) => setDoc(personType === "PJ" ? formatCNPJ(e.target.value) : formatCPF(e.target.value))}
              placeholder={personType === "PJ" ? "00.000.000/0000-00" : "000.000.000-00"} />
          </Field>
          <Field label="Inscrição estadual" htmlFor="state_registration" hint="Opcional (ou “Isento”)">
            <Input {...field("state_registration")} defaultValue={(v.state_registration as string) ?? ""} />
          </Field>
          <Field label={personType === "PJ" ? "Razão social" : "Nome completo"} htmlFor="legal_name" error={err.legal_name} className="sm:col-span-2">
            <Input {...field("legal_name")} required defaultValue={(v.legal_name as string) ?? ""} />
          </Field>
          <Field label="Nome fantasia" htmlFor="trade_name" className="sm:col-span-2">
            <Input {...field("trade_name")} defaultValue={(v.trade_name as string) ?? ""} />
          </Field>
          <Field label="Segmento da loja" htmlFor="business_segment" hint="Em que ramo a sua loja atua" className="sm:col-span-2">
            <datalist id="segments">{segments.map((s) => <option key={s} value={s} />)}</datalist>
            <Input {...field("business_segment")} list="segments" defaultValue={(v.business_segment as string) ?? ""} />
          </Field>
        </div>
      </Section>

      <Section title="Responsável e acesso">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome do responsável" htmlFor="contact_name" error={err.contact_name}>
            <Input {...field("contact_name")} required autoComplete="name" defaultValue={(v.contact_name as string) ?? ""} />
          </Field>
          <Field label="Telefone / WhatsApp" htmlFor="phone" error={err.phone}>
            <Input {...field("phone")} required inputMode="tel" autoComplete="tel" value={phone}
              onChange={(e) => setPhone(formatPhone(e.target.value))} placeholder="(11) 99999-9999" />
          </Field>
          <Field label="E-mail" htmlFor="email" error={err.email} className="sm:col-span-2">
            <Input {...field("email")} type="email" required autoComplete="email" defaultValue={(v.email as string) ?? ""} />
          </Field>
          <Field label="Senha" htmlFor="password" error={err.password} hint="Mínimo 8 caracteres, com letras e números">
            <Input {...field("password")} type="password" required autoComplete="new-password" />
          </Field>
          <Field label="Confirmar senha" htmlFor="password_confirm" error={err.password_confirm}>
            <Input {...field("password_confirm")} type="password" required autoComplete="new-password" />
          </Field>
        </div>
      </Section>

      <Section title="Endereço">
        <div className="grid gap-4 sm:grid-cols-6">
          <Field label="CEP" htmlFor="address.zip_code" error={err["address.zip_code"] ?? (cepStatus === "notfound" ? "CEP não encontrado — preencha manualmente" : undefined)}
            hint={cepStatus === "loading" ? "Buscando endereço…" : undefined} className="sm:col-span-2">
            <Input {...field("address.zip_code")} required inputMode="numeric" autoComplete="postal-code"
              value={addr.zip_code ?? ""} placeholder="00000-000"
              onChange={(e) => { const z = formatCEP(e.target.value); setAddr((a) => ({ ...a, zip_code: z })); if (z.length === 9) lookupCep(z); }} />
          </Field>
          <Field label="Rua" htmlFor="address.street" error={err["address.street"]} className="sm:col-span-4">
            <Input {...field("address.street")} required value={addr.street ?? ""} onChange={(e) => setAddr((a) => ({ ...a, street: e.target.value }))} />
          </Field>
          <Field label="Número" htmlFor="address.number" error={err["address.number"]} className="sm:col-span-2">
            <Input {...field("address.number")} required value={addr.number ?? ""} onChange={(e) => setAddr((a) => ({ ...a, number: e.target.value }))} />
          </Field>
          <Field label="Complemento" htmlFor="address.complement" className="sm:col-span-4">
            <Input {...field("address.complement")} value={addr.complement ?? ""} onChange={(e) => setAddr((a) => ({ ...a, complement: e.target.value }))} />
          </Field>
          <Field label="Bairro" htmlFor="address.district" error={err["address.district"]} className="sm:col-span-2">
            <Input {...field("address.district")} required value={addr.district ?? ""} onChange={(e) => setAddr((a) => ({ ...a, district: e.target.value }))} />
          </Field>
          <Field label="Cidade" htmlFor="address.city" error={err["address.city"]} className="sm:col-span-3">
            <Input {...field("address.city")} required value={addr.city ?? ""} onChange={(e) => setAddr((a) => ({ ...a, city: e.target.value }))} />
          </Field>
          <Field label="UF" htmlFor="address.state" error={err["address.state"]} className="sm:col-span-1">
            <Select {...field("address.state")} required value={addr.state ?? ""} onChange={(e) => setAddr((a) => ({ ...a, state: e.target.value }))}>
              <option value="" disabled>—</option>
              {UF.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
            </Select>
          </Field>
        </div>
      </Section>

      <div className="space-y-4">
        <label className="flex items-start gap-3 text-sm text-neutral-700">
          <input type="checkbox" name="accept_terms" className="mt-0.5 h-4 w-4 rounded border-neutral-300 accent-accent-600" />
          <span>
            Declaro que as informações são verdadeiras e concordo com o tratamento dos dados para análise
            cadastral e relacionamento comercial, conforme a LGPD.
          </span>
        </label>
        {err.accept_terms && <p className="text-xs font-medium text-red-600">{err.accept_terms}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "Enviando cadastro…" : "Enviar cadastro para análise"}
        </Button>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-neutral-500">{title}</legend>
      {children}
    </fieldset>
  );
}
