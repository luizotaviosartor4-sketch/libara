"use client";

import { useState, useTransition } from "react";
import { ChevronDown } from "lucide-react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { applyScenario, CALC_VERSION, discountSensitivity, SCENARIOS, split, warnings, type ScenarioId } from "@/lib/pricing/calc";
import { formatPercent, formatQty } from "@/lib/products";
import { cn, formatBRL } from "@/lib/utils/format";
import { CALC_FIELDS, CHANGE_FIELDS, DEFAULT_CHANGES, readCalc, runScenarios, type CalcField, type Raw } from "@/lib/pricing/form";
import { saveSimulationAction } from "../actions";

type Lot = { id: string; unit: string; quantity: number | null; minPrice: number | null; minOrder: number | null };
const REQUIRED = ["quantity", "buyPrice", "salePrice"];
const START: Raw = Object.fromEntries((["low", "high"] as const).flatMap((s) => CHANGE_FIELDS.map(([k]) => [`${s}.${k}`, String(DEFAULT_CHANGES[s][k])])));
const percent = (n: number | null) => (n === null ? "—" : formatPercent(n));
const days = (n: number | null) => (n === null ? "—" : `${Math.max(1, Math.ceil(n)).toLocaleString("pt-BR")} ${Math.ceil(n) <= 1 ? "dia" : "dias"}`);

export function Calculator({ initial, saved, lot }: { initial: Raw; saved: { title: string; version: number; note: string } | null; lot: Lot | null }) {
  const [raw, setRaw] = useState<Raw>({ ...START, ...initial });
  const [scenario, setScenario] = useState<ScenarioId>("base");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [title, setTitle] = useState("");
  const [titleError, setTitleError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const unit = lot?.unit ?? "un";
  const { input, changes, errors } = readCalc(raw);
  const ready = Object.keys(errors).length === 0;
  // Campo obrigatório ainda vazio não é erro: a tela só pede o que falta.
  const shown = (key: string) => (touched[key] || raw[key]?.trim() ? errors[key] : undefined);
  const set = (key: string, value: string) => setRaw((r) => ({ ...r, [key]: value }));
  const field = (f: CalcField) => (
    <Field key={f.key} label={f.label} htmlFor={f.key} error={shown(f.key)} hint={f.hint}>
      <Input id={f.key} inputMode="decimal" autoComplete="off" maxLength={30} value={raw[f.key] ?? ""} aria-invalid={Boolean(shown(f.key))}
        placeholder={f.optional ? "Não informado" : REQUIRED.includes(f.key) ? undefined : "0"} onChange={(e) => set(f.key, e.target.value)} onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))} />
    </Field>
  );

  function save(event: React.FormEvent) {
    event.preventDefault();
    if (title.trim().length < 2) return setTitleError("Dê um nome à simulação");
    start(async () => {
      const r = await saveSimulationAction(title, lot?.id ?? "", raw).catch((): ActionState => ({ error: "Sem conexão. Nada foi salvo." }));
      start(() => {
        if (r.ok) { setTitle(""); setTitleError(""); }
        else if (r.fields?.title) return setTitleError(r.fields.title);
        setNotice({ key: Date.now(), text: r.error ?? r.message ?? "Não foi possível salvar.", error: !r.ok });
      });
    });
  }

  const [main, ...groups] = CALC_FIELDS;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="space-y-4">
        {saved && <Alert title={saved.title}>{saved.note} Mude os números à vontade: a original continua guardada.{saved.version !== CALC_VERSION && " As fórmulas mudaram desde então, e o resultado abaixo usa as atuais."}</Alert>}
        <Card className="p-5"><h2 className="font-semibold text-navy-950">{main!.title}</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">{main!.fields.map(field)}</div>
          {lot?.quantity != null && ready && input.quantity > lot.quantity && <p className="mt-3 text-sm text-amber-800">O lote tem só {formatQty(lot.quantity, unit)}.</p>}
          {lot?.minOrder != null && ready && input.quantity < lot.minOrder && <p className="mt-3 text-sm text-amber-800">O pedido mínimo deste lote é {formatQty(lot.minOrder, unit)}.</p>}
        </Card>
        {groups.map((g) => {
          const filled = g.fields.filter((f) => raw[f.key]?.trim()).length, wrong = g.fields.some((f) => shown(f.key));
          return <Group key={g.title} title={g.title} wrong={wrong} note={wrong ? "Revise os números" : filled ? `${filled} de ${g.fields.length} preenchidos` : "Em branco"}><div className="grid gap-4 sm:grid-cols-2">{g.fields.map(field)}</div></Group>;
        })}
        <Group title="Cenários" wrong={Boolean(errors.low ?? errors.high)} note={errors.low || errors.high ? "Revise os números" : "Conservador e otimista"}>
          <p className="text-sm leading-relaxed text-neutral-600">Quanto cada cenário muda em relação ao base. Os números já preenchidos são só um ponto de partida, não são dados de mercado. Ajuste para a sua realidade.</p>
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-x-2 gap-y-2 text-sm">
            <span /><span className="text-center text-xs font-medium text-neutral-600">Conservador</span><span className="text-center text-xs font-medium text-neutral-600">Otimista</span>
            {CHANGE_FIELDS.map(([k, label]) => [
              <span key={k} className="text-neutral-800">{label}</span>,
              ...(["low", "high"] as const).map((s) => <Input key={`${s}.${k}`} aria-label={`${label}, ${s === "low" ? "conservador" : "otimista"}`} autoComplete="off" maxLength={10} className="text-center" value={raw[`${s}.${k}`] ?? ""} onChange={(e) => set(`${s}.${k}`, e.target.value)} />),
            ])}
          </div>
          {(["low", "high"] as const).map((s) => errors[s] && <p key={s} role="alert" className="mt-3 text-sm text-red-700">{s === "low" ? "Conservador" : "Otimista"}: {errors[s]}</p>)}
        </Group>
      </div>

      {!ready ? (
        <Card className="p-6 text-center lg:sticky lg:top-24">
          <h2 className="font-semibold text-navy-950">{REQUIRED.some((k) => !raw[k]?.trim()) ? "Preencha o essencial" : "Revise os números"}</h2>
          <p className="mt-1 text-sm text-neutral-600">{REQUIRED.some((k) => !raw[k]?.trim()) ? "Com quantidade, preço de compra e preço de venda, o resultado aparece aqui." : "Há um campo destacado que impede a conta."}</p>
        </Card>
      ) : <Results key="r" {...{ input, changes, scenario, setScenario, unit, lot }}>
        <form onSubmit={save} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <Field label="Nome da simulação" htmlFor="sim-title" error={titleError} className="min-w-0 flex-1"><Input id="sim-title" maxLength={120} value={title} placeholder="Compra de 200 pares" onChange={(e) => { setTitle(e.target.value); setTitleError(""); }} aria-invalid={Boolean(titleError)} /></Field>
          <Button disabled={pending} className="sm:mt-[1.6rem]">{pending ? "Salvando…" : "Salvar simulação"}</Button>
        </form>
      </Results>}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </div>
  );
}

function Group({ title, note, wrong, children }: { title: string; note: string; wrong: boolean; children: React.ReactNode }) {
  return (
    <details className="group rounded-[var(--radius-card)] border border-neutral-200/80 bg-white shadow-card">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1"><span className="block font-semibold text-navy-950">{title}</span><span className={cn("block text-sm", wrong ? "text-red-700" : "text-neutral-600")}>{note}</span></span>
        <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-neutral-500 transition-transform group-open:rotate-180" />
      </summary>
      <div className="animate-enter px-5 pb-5">{children}</div>
    </details>
  );
}

type Read = ReturnType<typeof readCalc>;
function Results({ input, changes, scenario, setScenario, unit, lot, children }: { input: Read["input"]; changes: Read["changes"]; scenario: ScenarioId; setScenario: (s: ScenarioId) => void; unit: string; lot: Lot | null; children: React.ReactNode }) {
  const all = runScenarios(input, changes);
  const now = scenario === "base" ? input : applyScenario(input, changes[scenario]);
  const r = all[scenario], notes = warnings(now, r), parts = split(input, lot?.minPrice ?? null);
  const loss = r.operatingResult < 0;
  const rows: [string, string, string?][] = [
    ["Custo por unidade", formatBRL(r.unitCost), "Compra, imposto, frete, seguro e outros"],
    ["Capital imobilizado", formatBRL(r.investment), "Lote mais custos fixos"],
    ["Preço praticado", formatBRL(r.effectivePrice), "Já com o desconto"],
    ["Receita", formatBRL(r.revenue), `${formatQty(Math.round(r.soldUnits * 1000) / 1000, unit)} vendidas`],
    ["Multiplicador (markup)", r.markup === null ? "—" : `${r.markup.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}×`, r.markupPct === null ? undefined : `${percent(r.markupPct)} sobre o custo`],
    ["Margem bruta", percent(r.grossMarginPct), formatBRL(r.grossProfit)],
    ["Margem de contribuição", percent(r.contributionPct), r.contributionUnit === null ? undefined : `${formatBRL(r.contributionUnit)} por unidade vendida`],
    ["Ponto de equilíbrio", r.breakEvenUnits === null ? "Inviável" : `${formatQty(r.breakEvenUnits, unit)}`, r.breakEvenUnits === null ? "Cada venda dá prejuízo" : r.breakEvenUnits > r.soldUnits ? "Mais do que o lote permite vender" : "Para cobrir os custos fixos"],
    ["Retorno do dinheiro", days(r.paybackDays), r.paybackDays === null ? (now.turnoverDays === null ? "Informe em quantos dias vende" : "Não se paga neste prazo") : `Vendendo tudo em ${days(now.turnoverDays)}`],
    ...(now.targetMarginPct !== null ? [["Preço para a margem desejada", r.targetPrice === null ? "Não existe" : formatBRL(r.targetPrice), `${percent(now.targetMarginPct)} de contribuição`] as [string, string, string]] : []),
  ];
  return (
    <div className="min-w-0 space-y-4">
      <section aria-label="Resultado" className="brand-surface animate-enter rounded-[var(--radius-card)] p-5 text-white shadow-card">
        <div role="group" aria-label="Cenário" className="grid grid-cols-3 gap-1 rounded-2xl bg-white/10 p-1">
          {SCENARIOS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={scenario === id} onClick={() => setScenario(id)}
              className={cn("min-w-0 rounded-xl px-1 py-2 text-xs font-medium transition sm:text-sm", scenario === id ? "bg-accent-500 text-navy-950" : "text-navy-100 hover:bg-white/10")}>
              {label}<span className="block truncate text-[11px] tabular-nums sm:text-xs">{percent(all[id].roiPct)}</span>
            </button>
          ))}
        </div>
        <p className="mt-5 text-sm text-navy-100">{loss ? "Prejuízo simulado" : "Resultado simulado"}</p>
        <p aria-live="polite" className="mt-0.5 break-words text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">{formatBRL(r.operatingResult)}</p>
        <p className="mt-1 text-sm text-navy-100">{percent(r.roiPct)} de retorno sobre {formatBRL(r.investment)} investidos</p>
        <p className="mt-4 border-t border-white/15 pt-3 text-xs leading-relaxed text-navy-200">É uma simulação com os números que você digitou. Não garante venda, prazo nem lucro.</p>
      </section>
      {notes.length > 0 && <Alert tone="warning" title="Antes de decidir"><ul className="space-y-1">{notes.map((n) => <li key={n}>{n}</li>)}</ul></Alert>}
      <Card className="p-5">
        <h2 className="font-semibold text-navy-950">Detalhes do cenário {SCENARIOS.find(([id]) => id === scenario)![1].toLowerCase()}</h2>
        <dl className="mt-2 divide-y divide-neutral-100 text-sm">
          {rows.map(([label, value, note]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className="min-w-0 text-neutral-800">{label}{note && <span className="block text-xs text-neutral-600">{note}</span>}</dt>
              <dd className="shrink-0 text-right font-semibold tabular-nums text-navy-950">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold text-navy-950">E se precisar baixar o preço?</h2>
        <table className="mt-3 w-full text-sm tabular-nums">
          <thead><tr className="text-xs text-neutral-600"><th scope="col" className="pb-2 text-left font-medium">Desconto a mais</th><th scope="col" className="pb-2 text-right font-medium">Preço</th><th scope="col" className="pb-2 text-right font-medium">Resultado</th></tr></thead>
          <tbody className="divide-y divide-neutral-100">
            {discountSensitivity(now).map((d) => (
              <tr key={d.extra}><th scope="row" className="py-2 text-left font-normal text-neutral-800">{d.extra ? `${d.extra}%` : "Nenhum"}</th><td className="py-2 text-right text-neutral-900">{formatBRL(d.price)}</td>
                <td className={cn("py-2 text-right font-medium", d.operatingResult < 0 ? "text-red-700" : "text-navy-950")}>{formatBRL(d.operatingResult)}</td></tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold text-navy-950">Quem recebe o quê</h2>
        <p className="mt-1 text-sm text-neutral-600">Do valor pago pela mercadoria, sem frete e impostos.</p>
        <dl className="mt-2 divide-y divide-neutral-100 text-sm">
          {([["O comprador paga", formatBRL(parts.paid)], ["A LIBARA recebe", parts.libara === null ? "Não definido" : formatBRL(parts.libara)], ["O fornecedor recebe", formatBRL(parts.supplier)]] as const).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-neutral-800">{k}</dt><dd className="font-semibold tabular-nums text-navy-950">{v}</dd></div>
          ))}
        </dl>
        {parts.belowMin && <p className="mt-2 text-sm text-amber-800">O fornecedor receberia {formatBRL(parts.supplierUnit)} por unidade, abaixo do mínimo dele ({formatBRL(lot!.minPrice!)}).</p>}
      </Card>
      <Group title="Como a conta é feita" wrong={false} note="Fórmulas e limites">
        <ul className="space-y-2 text-sm leading-relaxed text-neutral-800">
          <li><b>Custo por unidade</b> = preço + impostos que não voltam + (frete + seguro + outros custos) ÷ quantidade.</li>
          <li><b>Unidades vendidas</b> = quantidade, menos perdas, menos devoluções. O que se perde ou volta não é vendido de novo, e o custo continua na conta.</li>
          <li><b>Margem bruta</b> = receita − custo do lote. <b>Contribuição</b> = margem bruta − impostos, taxas e entregas.</li>
          <li><b>Resultado</b> = contribuição − custos fixos. <b>Retorno</b> = resultado ÷ (custo do lote + custos fixos).</li>
          <li><b>Ponto de equilíbrio</b> = custos fixos ÷ contribuição por unidade, arredondado para cima.</li>
          <li><b>Preço para a margem desejada</b> = custo ÷ [1 − (impostos + taxas + margem)].</li>
          <li><b>Retorno do dinheiro</b>: supõe vender a mesma quantidade todos os dias, até o fim do prazo.</li>
          <li>Não inclui juros, imposto de renda nem prazo para receber as vendas. As alíquotas são as que você digitou: confirme com o contador.</li>
        </ul>
        <p className="mt-3 text-xs text-neutral-600">Versão {CALC_VERSION} das fórmulas.</p>
      </Group>
      <Card className="p-5">{children}</Card>
    </div>
  );
}
