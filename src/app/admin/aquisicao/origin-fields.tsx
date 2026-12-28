"use client";

import { Field, Input, Select } from "@/components/ui";
import { CONTACT_KINDS, LEGAL_BASES } from "@/lib/acquisition";

/** Etiquetas e origem dos dados: iguais no cadastro de lojista e de fornecedor. */
export function OriginFields({ v, err, tags }: { v: Record<string, string>; err: Record<string, string>; tags: string[] }) {
  return (
    <>
      <Field label="Etiquetas" htmlFor="tags" error={err.tags} hint={tags.length ? `Separe por vírgula. Já usadas: ${tags.slice(0, 6).join(", ")}.` : "Separe por vírgula. Exemplo: feira 2027, papelaria."}><Input id="tags" name="tags" maxLength={600} defaultValue={v.tags ?? ""} aria-invalid={Boolean(err.tags)} /></Field>
      <Field label="Dados obtidos em" htmlFor="obtained_on" error={err.obtained_on}><Input id="obtained_on" name="obtained_on" type="date" defaultValue={v.obtained_on ?? ""} aria-invalid={Boolean(err.obtained_on)} /></Field>
      <Field label="Por que podemos falar com esta empresa" htmlFor="legal_basis" error={err.legal_basis} hint="Base legal da LGPD.">
        <Select id="legal_basis" name="legal_basis" key={`b-${v.legal_basis ?? ""}`} defaultValue={v.legal_basis ?? ""}><option value="">Não informado</option>{Object.entries(LEGAL_BASES).map(([k, b]) => <option key={k} value={k}>{b.label}</option>)}</Select>
      </Field>
      <Field label="O telefone ou e-mail é" htmlFor="contact_kind" error={err.contact_kind}>
        <Select id="contact_kind" name="contact_kind" key={`k-${v.contact_kind ?? ""}`} defaultValue={v.contact_kind ?? ""}><option value="">Não informado</option>{Object.entries(CONTACT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </Field>
    </>
  );
}

/** Os mesmos campos na importação, onde valem para a planilha inteira. */
export function OriginInputs({ value, err, tags, onChange }: { value: { tags: string; legal_basis: string; contact_kind: string; obtained_on: string }; err: Record<string, string>; tags: string[]; onChange: (part: Partial<{ tags: string; legal_basis: string; contact_kind: string; obtained_on: string }>) => void }) {
  return (
    <>
      <Field label="Etiquetas" htmlFor="tags" error={err.tags} hint={tags.length ? `Separe por vírgula. Já usadas: ${tags.slice(0, 6).join(", ")}.` : "Separe por vírgula. Exemplo: feira 2027, papelaria."}><Input id="tags" maxLength={600} value={value.tags} onChange={(e) => onChange({ tags: e.target.value })} aria-invalid={Boolean(err.tags)} /></Field>
      <Field label="Dados obtidos em" htmlFor="obtained_on" error={err.obtained_on}><Input id="obtained_on" type="date" value={value.obtained_on} onChange={(e) => onChange({ obtained_on: e.target.value })} aria-invalid={Boolean(err.obtained_on)} /></Field>
      <Field label="Por que podemos falar com elas" htmlFor="legal_basis" error={err.legal_basis} hint={LEGAL_BASES[value.legal_basis as keyof typeof LEGAL_BASES]?.hint ?? "Base legal da LGPD."}>
        <Select id="legal_basis" value={value.legal_basis} onChange={(e) => onChange({ legal_basis: e.target.value })}><option value="">Não informado</option>{Object.entries(LEGAL_BASES).map(([k, b]) => <option key={k} value={k}>{b.label}</option>)}</Select>
      </Field>
      <Field label="Os telefones e e-mails são" htmlFor="contact_kind" error={err.contact_kind}>
        <Select id="contact_kind" value={value.contact_kind} onChange={(e) => onChange({ contact_kind: e.target.value })}><option value="">Não informado</option>{Object.entries(CONTACT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </Field>
    </>
  );
}
