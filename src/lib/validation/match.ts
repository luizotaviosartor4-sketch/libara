import { z } from "zod";
import { CONDITIONS, type Condition } from "../lots";
import { CHANNELS, type Channel } from "../match/match";
import type { Factor } from "../match/score";
import { parseQty } from "../products";
import { todayBR } from "../proposals";
import { optionalText } from "./admin";
import { money } from "./leads";
import { UF } from "./uf";

const keys = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as [T, ...T[]];
const several = <T extends string>(values: readonly [T, ...T[]]) => z.array(z.enum(values, "Opção inválida")).max(60);
const number = (max: number, message: string, whole = false) => z.string().transform((v, ctx) => {
  const n = parseQty(v.replace("%", ""));
  if (n !== null && (!(n > 0) || n > max || (whole && !Number.isInteger(n)))) { ctx.addIssue({ code: "custom", message }); return z.NEVER; }
  return n;
});

export const buyerSchema = z.object({
  category_ids: z.array(z.string().uuid("Categoria inválida")).max(60, "Escolha até 60 categorias"),
  conditions: several(keys<Condition>(CONDITIONS)), states: several(UF), channels: several(keys<Channel>(CHANNELS)),
  budget: money.refine((v) => v === null || v > 0, "Use um valor maior que zero"),
  min_quantity: number(99_999_999, "Quantidade inválida. Exemplo: 50"),
  target_margin_pct: number(99, "De 1 a 99"),
  max_turnover_days: number(3650, "Use dias inteiros, até 3.650", true),
  freight: z.union([z.literal(""), z.enum(["supplier", "any"])], "Opção inválida").transform((v) => v || null),
  payment_terms: optionalText(200), notes: optionalText(2000),
  looking: z.boolean(),
});

export const priceSchema = z.object({
  lot_id: z.string().uuid(),
  audience: z.enum(["consumer", "reseller"], "Escolha o tipo de preço"),
  equivalent: z.enum(["yes", "no"], "Diga se é o mesmo produto").transform((v) => v === "yes"),
  seller: z.string().trim().min(2, "Diga onde viu").max(120, "Máximo de 120 letras"),
  url: z.string().trim().max(1000, "Link longo demais").refine((v) => v === "" || (/^https?:\/\//i.test(v) && URL.canParse(v)), "Cole o link inteiro, começando com https://").transform((v) => v || null),
  price: money.refine((v) => v === null || v > 0, "Use um valor maior que zero").refine((v) => v !== null, "Informe o preço"),
  pack_qty: number(999_999, "Quantidade inválida").transform((v) => v ?? 1),
  freight: money,
  condition: z.enum(keys<Condition>(CONDITIONS), "Escolha a condição"),
  variant: optionalText(200), note: optionalText(500),
  observed_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data").refine((v) => !Number.isNaN(Date.parse(v)) && v >= "2020-01-01", "Data inválida").refine((v) => v <= todayBR(), "A data não pode ser no futuro"),
  // "when": confere junto com os outros campos, e não só depois que eles estiverem certos.
}).refine((v) => Boolean(v?.url) || (v?.note?.length ?? 0) >= 3, { path: ["url"], message: "Cole o link ou conte na observação onde viu", when: () => true });

const weight = z.string().trim().regex(/^\d{1,3}$/, "De 0 a 100").transform(Number).pipe(z.number().max(100, "De 0 a 100"));
export const weightsSchema = z.object({ contribution: weight, price: weight, demand: weight, turnover: weight, quality: weight, logistics: weight } satisfies Record<Factor, typeof weight>)
  .superRefine((v, ctx) => {
    const sum = Object.values(v).reduce((s, n) => s + n, 0);
    if (sum !== 100) ctx.addIssue({ code: "custom", path: ["sum"], message: `Os pesos precisam somar 100. Agora somam ${sum}.` });
  });
