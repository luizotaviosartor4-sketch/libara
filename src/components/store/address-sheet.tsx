"use client";

import { useState, useTransition } from "react";
import { addAddressAction, type AddressState } from "@/app/(loja)/conta/actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { formatCEP } from "@/lib/utils/format";
import { UF } from "@/lib/validation/uf";

/** Endereço novo do lojista. O CEP preenche a rua, quando a consulta pública responde. */
export function AddressSheet({ recipient, onClose, onSaved }: { recipient: string; onClose: () => void; onSaved: (id: string) => void }) {
  const [a, setA] = useState<Record<string, string>>({ recipient, zip_code: "", street: "", number: "", complement: "", district: "", city: "", state: "" });
  const [state, setState] = useState<AddressState>({});
  const [pending, start] = useTransition();
  const err = state.fields ?? {};
  const set = (key: string, value: string) => { setState({}); setA((x) => ({ ...x, [key]: value })); };

  async function lookup(cep: string) {
    try {
      const data = await (await fetch(`https://viacep.com.br/ws/${cep.replace(/\D/g, "")}/json/`)).json();
      if (!data.erro) setA((x) => ({ ...x, street: data.logradouro || x.street, district: data.bairro || x.district, city: data.localidade || x.city, state: data.uf || x.state }));
    } catch { /* sem a consulta, a pessoa digita */ }
  }
  const field = (name: string, label: string, className: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label} htmlFor={`end-${name}`} error={err[name]} className={className}>
      <Input id={`end-${name}`} value={a[name]} onChange={(e) => set(name, e.target.value)} aria-invalid={Boolean(err[name])} {...props} />
    </Field>
  );
  return (
    <Sheet title="Novo endereço" onClose={onClose}>
      <form noValidate className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await addAddressAction(a).catch((): AddressState => ({ error: "Sem conexão. O endereço não foi salvo." }));
          start(() => { if (r.id) onSaved(r.id); else setState(r); });
        });
      }}>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <div className="grid max-h-[55dvh] grid-cols-6 gap-3 overflow-y-auto overscroll-contain p-1">
          {field("zip_code", "CEP", "col-span-3", { inputMode: "numeric", autoComplete: "postal-code", placeholder: "00000-000", onChange: (e) => { const z = formatCEP(e.target.value); set("zip_code", z); if (z.length === 9) void lookup(z); } })}
          <Field label="Estado" htmlFor="end-state" error={err.state} className="col-span-3"><Select id="end-state" value={a.state} onChange={(e) => set("state", e.target.value)} aria-invalid={Boolean(err.state)}><option value="">Escolha</option>{UF.map((u) => <option key={u}>{u}</option>)}</Select></Field>
          {field("street", "Rua", "col-span-4", { maxLength: 160 })}
          {field("number", "Número", "col-span-2", { maxLength: 20 })}
          {field("district", "Bairro", "col-span-3", { maxLength: 100 })}
          {field("city", "Cidade", "col-span-3", { maxLength: 100 })}
          {field("complement", "Complemento", "col-span-6", { maxLength: 80 })}
          {field("recipient", "Quem recebe", "col-span-6", { maxLength: 120, autoComplete: "name" })}
        </div>
        <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : "Salvar endereço"}</Button>
      </form>
    </Sheet>
  );
}
