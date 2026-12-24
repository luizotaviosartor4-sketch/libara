"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert, Button, buttonClass, Card, Field, Input } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { saveStoreAction } from "../actions";

type Facts = { products: number; noPhoto: number; sold: number; customers: number };
export function StoreSettingsForm({ initial, facts }: { initial: { store_open: boolean; show_prices_public: boolean; min_order_amount: string }; facts: Facts }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveStoreAction, {});
  const v = state.values;
  const on = (key: "store_open" | "show_prices_public") => (v ? v[key] === "on" : initial[key]);
  const numbers: [string, number][] = [["Produtos à venda", facts.products], ["Sem foto", facts.noPhoto], ["Sem estoque", facts.sold], ["Lojistas aprovados", facts.customers]];
  return (
    <div className="max-w-2xl space-y-4">
      <Card className="p-5">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">{numbers.map(([label, n]) => <div key={label}><dd className="text-2xl font-semibold tabular-nums text-navy-950">{n.toLocaleString("pt-BR")}</dd><dt className="text-xs text-neutral-600">{label}</dt></div>)}</dl>
        <div className="mt-4 flex flex-wrap gap-2"><Link href="/loja" className={buttonClass("outline", "sm")}>Ver a loja</Link>{facts.noPhoto > 0 && <Link href="/admin/produtos?mostrar=sem-foto" className={buttonClass("outline", "sm")}>Colocar fotos</Link>}</div>
      </Card>
      <Card className="p-5 sm:p-6">
        <form action={action} className="space-y-5" noValidate>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          {state.ok && <Alert tone="success">{state.message}</Alert>}
          <div key={JSON.stringify(v)} className="space-y-5">
            <Switch name="store_open" title="Loja aberta" text="Qualquer pessoa vê os produtos. Só lojista aprovado faz pedido. Fechada, só a equipe vê." on={on("store_open")} />
            <Switch name="show_prices_public" title="Mostrar preços para visitantes" text="Mostra o preço de tabela a quem não entrou. Desligado, o preço só aparece para o lojista aprovado." on={on("show_prices_public")} />
          </div>
          <Field label="Pedido mínimo (R$)" htmlFor="min_order_amount" error={state.fields?.min_order_amount} hint="Vale para quem não tem mínimo próprio no nível. Em branco, sem mínimo.">
            <Input id="min_order_amount" name="min_order_amount" inputMode="decimal" autoComplete="off" placeholder="Sem mínimo" defaultValue={v ? v.min_order_amount : initial.min_order_amount} aria-invalid={Boolean(state.fields?.min_order_amount)} />
          </Field>
          <Button disabled={pending}>{pending ? "Salvando…" : "Salvar"}</Button>
        </form>
      </Card>
    </div>
  );
}

function Switch({ name, title, text, on }: { name: string; title: string; text: string; on: boolean }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span><span className="block font-medium text-navy-950">{title}</span><span className="block text-sm leading-relaxed text-neutral-600">{text}</span></span>
      <span className="relative mt-0.5 shrink-0">
        <input type="checkbox" name={name} defaultChecked={on} className="peer sr-only" />
        <span aria-hidden className="block h-7 w-12 rounded-full bg-neutral-300 transition duration-200 peer-checked:bg-accent-500 peer-focus-visible:ring-4 peer-focus-visible:ring-accent-500/30" />
        <span aria-hidden className="absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition duration-300 ease-spring peer-checked:translate-x-5" />
      </span>
    </label>
  );
}
