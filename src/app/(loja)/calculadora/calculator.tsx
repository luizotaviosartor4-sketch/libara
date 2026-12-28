"use client";

import { useState } from "react";
import { Card, Field, Input } from "@/components/ui";
import { calculate, warnings } from "@/lib/pricing/calc";
import { CALC_FIELDS, readCalc, type Raw } from "@/lib/pricing/form";
import { formatPercent } from "@/lib/products";
import { cn, formatBRL } from "@/lib/utils/format";

const KEYS = ["quantity", "buyPrice", "salePrice", "freightIn", "saleTaxPct", "feesPct"];
const FIELDS = KEYS.map((k) => CALC_FIELDS.flatMap((g) => g.fields).find((f) => f.key === k)!);
const REQUIRED = KEYS.slice(0, 3);

/** Versão curta da calculadora interna, com as mesmas contas. */
export function PublicCalculator() {
  const [raw, setRaw] = useState<Raw>({});
  const { input, errors } = readCalc(raw);
  const missing = REQUIRED.some((k) => !raw[k]?.trim()), ready = !missing && !Object.keys(errors).length;
  const r = ready ? calculate(input) : null;
  const loss = r !== null && r.operatingResult < 0;
  const perUnit = r?.contributionUnit ?? null;
  return (
    <Card className="overflow-hidden lg:grid lg:grid-cols-2">
      <div className="p-5 sm:p-7">
        <h2 className="text-xl font-semibold text-navy-950">Seus números</h2>
        <p className="mt-1 text-sm text-neutral-600">O resultado muda enquanto você digita.</p>
        <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4">
          {FIELDS.map((f, i) => {
            const error = raw[f.key]?.trim() ? errors[f.key] : undefined;
            return (
              <Field key={f.key} label={f.label} htmlFor={f.key} error={error} className={cn("flex flex-col justify-end", i === 0 && "col-span-2")}>
                <Input id={f.key} inputMode="decimal" autoComplete="off" value={raw[f.key] ?? ""} aria-invalid={Boolean(error)} onChange={(e) => setRaw({ ...raw, [f.key]: e.target.value })} />
              </Field>
            );
          })}
        </div>
      </div>
      <div className="brand-surface p-5 text-white sm:p-7" aria-live="polite">
        {!r ? (
          <div className="grid h-full min-h-48 place-items-center text-center"><p className="max-w-xs text-sm leading-relaxed text-navy-100">{missing ? "Preencha a quantidade, a compra e a venda para ver quanto pode sobrar." : "Corrija os campos em vermelho para ver o resultado."}</p></div>
        ) : (
          <>
            <p className="text-sm text-navy-100">{loss ? "Neste cenário, a compra dá prejuízo de" : "Se vender tudo, pode sobrar"}</p>
            <p className={cn("mt-1 break-words text-4xl font-semibold tabular-nums tracking-tight", loss ? "text-red-300" : "text-accent-500")}>{formatBRL(Math.abs(r.operatingResult))}</p>
            <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
              {([["Você investe", formatBRL(r.investment)], ["Custo por unidade", formatBRL(r.unitCost)], ["Sobra por unidade", perUnit === null ? "—" : formatBRL(perUnit)], ["Sobra por venda", r.contributionPct === null ? "—" : formatPercent(r.contributionPct)]] as const).map(([l, t]) => (
                <div key={l}><dt className="text-navy-200">{l}</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{t}</dd></div>
              ))}
            </dl>
            <ul className="mt-6 space-y-1.5 border-t border-white/10 pt-4 text-xs leading-relaxed text-navy-100">
              {warnings(input, r).filter((w) => !w.startsWith("Impostos da compra") && !w.startsWith("Prazo de giro")).map((w) => <li key={w}>{w}</li>)}
              <li>Simulação com os números que você digitou. Não garante lucro nem prazo de venda.</li>
            </ul>
          </>
        )}
      </div>
      <details className="border-t border-neutral-100 px-5 py-4 text-sm lg:col-span-2 sm:px-7">
        <summary className="cursor-pointer font-medium text-navy-950">Como a conta é feita</summary>
        <ul className="mt-2 space-y-1 leading-relaxed text-neutral-700">
          <li>Custo por unidade = preço de compra + frete da compra ÷ quantidade.</li>
          <li>Sobra por unidade = preço de venda − impostos e taxas da venda − custo por unidade.</li>
          <li>Sobra total = sobra por unidade × quantidade, contando que tudo seja vendido.</li>
          <li>Ficam de fora aluguel, salários, perdas, devoluções e impostos da compra. Coloque-os na sua decisão.</li>
        </ul>
      </details>
    </Card>
  );
}
