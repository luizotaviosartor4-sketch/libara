"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveEntityAction } from "@/app/admin/crm/actions";
import { Alert, Button, Field, Input, Select, buttonClass, inputClass } from "@/components/ui";
import { ENTITIES, type EntityKey, type FieldDef } from "@/lib/crm/entities";
import { UF_LIST } from "@/lib/crm/labels";
import type { FormState } from "@/lib/crm/server";
import { cn } from "@/lib/utils/format";

type Option = { value: string; label: string };

const SPAN: Record<number, string> = { 2: "sm:col-span-2", 3: "sm:col-span-3", 6: "sm:col-span-6" };

export function EntityForm({
  entity, id, initial, refs, cancelHref,
}: {
  entity: EntityKey;
  id: string | null;
  initial: Record<string, string>;
  refs: Partial<Record<string, Option[]>>;
  cancelHref: string;
}) {
  const def = ENTITIES[entity];
  const [state, action, pending] = useActionState<FormState, FormData>(saveEntityAction.bind(null, entity, id), {});
  const values = state.raw ?? initial;
  const fields = def.fields.filter((f) => !(f.createOnly && id !== null));

  return (
    <form action={action} key={state.attempt ?? 0} className="space-y-6" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <div className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-6">
        {fields.map((f) => (
          <FieldRow key={f.name} f={f} value={values[f.name] ?? ""} error={state.fieldErrors?.[f.name]}
            options={f.ref ? refs[f.ref] ?? [] : undefined} hasRaw={Boolean(state.raw)} />
        ))}
      </div>
      <div className="flex flex-wrap gap-2 border-t border-neutral-200 pt-5">
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : id ? "Salvar alterações" : `Cadastrar ${def.singular}`}</Button>
        <Link href={cancelHref} className={buttonClass("outline")}>Cancelar</Link>
      </div>
    </form>
  );
}

function FieldRow({ f, value, error, options, hasRaw }: { f: FieldDef; value: string; error?: string; options?: Option[]; hasRaw: boolean }) {
  const id = `f-${f.name}`;
  const common = {
    id, name: f.name, "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined, required: f.required,
  } as const;
  const span = SPAN[f.span ?? 3];

  const section = f.section ? (
    <h3 className="pt-2 text-sm font-semibold text-navy-950 sm:col-span-6">{f.section}</h3>
  ) : null;

  if (f.type === "bool") {
    // Sem "raw" a caixa vem do registro ("true"); com "raw" vem do formulário ("on").
    const checked = hasRaw ? value === "on" : value === "true";
    return (
      <>
        {section}
        <label className={cn("flex items-center gap-2 text-sm text-neutral-800", span)}>
          <input type="checkbox" name={f.name} defaultChecked={checked} className="h-4 w-4 accent-[var(--color-accent-600)]" />
          {f.label}
        </label>
      </>
    );
  }

  let control: React.ReactNode;
  switch (f.type) {
    case "textarea":
      control = <textarea {...common} defaultValue={value} rows={3} maxLength={f.max} className={cn(inputClass, "min-h-20")} />;
      break;
    case "select":
      control = (
        <Select {...common} defaultValue={value}>
          {!f.required && <option value="">—</option>}
          {Object.entries(f.options ?? {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      );
      break;
    case "uf":
      control = (
        <Select {...common} defaultValue={value}>
          <option value="">—</option>
          {UF_LIST.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
        </Select>
      );
      break;
    case "ref":
      control = (
        <Select {...common} defaultValue={value}>
          <option value="">{f.required ? "Selecione" : "—"}</option>
          {(options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      );
      break;
    case "date":
      control = <Input {...common} type="date" defaultValue={value} />;
      break;
    case "datetime":
      control = <Input {...common} type="datetime-local" defaultValue={value} />;
      break;
    case "email":
      control = <Input {...common} type="email" defaultValue={value} maxLength={160} autoComplete="off" />;
      break;
    case "int":
    case "decimal":
    case "money":
    case "percent":
      control = <Input {...common} inputMode="decimal" defaultValue={value} placeholder={f.placeholder ?? (f.type === "money" ? "0,00" : undefined)} />;
      break;
    default:
      control = <Input {...common} type="text" defaultValue={value} maxLength={f.max ?? 200} placeholder={f.placeholder}
        inputMode={f.type === "phone" || f.type === "cep" || f.type === "document" ? "numeric" : undefined} />;
  }

  const empty = f.type === "ref" && options && options.length === 0;
  return (
    <>
      {section}
      <Field label={`${f.label}${f.required ? " *" : ""}`} htmlFor={id} error={error}
        hint={empty ? "Nenhuma opção cadastrada ainda." : f.hint} className={span}>
        {control}
      </Field>
    </>
  );
}
