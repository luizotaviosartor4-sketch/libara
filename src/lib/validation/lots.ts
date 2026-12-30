import { z } from "zod";
import { CONDITIONS, EVIDENCE, FREIGHTS, LOT_STATUS, type Condition, type Evidence, type Freight, type LotStatus } from "../lots";
import { CHANNELS, type Channel } from "../match/match";
import { readCities } from "../resale";
import { isFractional, isValidEan, parseQty, UNITS } from "../products";
import { optionalId, optionalText } from "./admin";
import { money } from "./leads";
import { UF } from "./uf";

const keys = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as [T, ...T[]];
const choice = <T extends string>(o: Record<T, unknown>) => z.union([z.literal(""), z.enum(keys(o))], "Opção inválida").transform((v) => (v || null) as T | null);
const quantity = z.string().transform((v, ctx) => {
  const n = parseQty(v);
  if (n !== null && (!(n > 0) || n > 99_999_999)) { ctx.addIssue({ code: "custom", message: "Quantidade inválida. Exemplo: 500" }); return z.NEVER; }
  return n;
});
const price = money.refine((v) => v === null || v > 0, "Use um valor maior que zero");
const date = z.string().refine((v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && v >= "1950-01-01" && v < "2100-01-01"), "Data inválida").transform((v) => v || null);

/** Rascunho aceita quase tudo em branco: o que falta é cobrado ao enviar para análise. */
export const lotSchema = z.object({
  supplier_id: z.string().uuid("Escolha o fornecedor"),
  title: z.string().trim().min(2, "Diga o que é a mercadoria").max(200, "Máximo de 200 caracteres"),
  category_id: optionalId,
  description: optionalText(4000),
  brand: optionalText(100), sku: optionalText(60), batch_code: optionalText(60),
  gtin: z.string().transform((v) => v.replace(/[\s.-]/g, "") || null).refine((v) => v === null || isValidEan(v), "Código de barras inválido"),
  quantity, min_order_qty: quantity,
  unit: z.enum(UNITS.map(([code]) => code) as [string, ...string[]], "Escolha a unidade"),
  asking_price: price, min_price: price,
  condition: choice<Condition>(CONDITIONS),
  freight: choice<Freight>(FREIGHTS), freight_notes: optionalText(300), payment_terms: optionalText(200),
  city: optionalText(100),
  state: z.union([z.literal(""), z.enum(UF)], "Estado inválido").transform((v) => v || null),
  stock_since: date, available_until: date, manufactured_on: date, expires_on: date,
  certification: optionalText(300), warranty: optionalText(300), restrictions: optionalText(1000), legal_issue: optionalText(500), notes: optionalText(2000),
  blocked_channels: z.array(z.enum(keys<Channel>(CHANNELS), "Opção inválida")).max(4, "Deixe pelo menos um lugar onde a loja possa revender").default([]),
  blocked_states: z.array(z.enum(UF, "Estado inválido")).max(26, "Deixe pelo menos um estado").default([]),
  blocked_cities: z.string().default("").transform((v, ctx) => {
    const { cities, bad } = readCities(v);
    if (bad.length) ctx.addIssue({ code: "custom", message: `Escreva a cidade com o estado: ${bad[0]!.slice(0, 40)}/RS` });
    else if (cities.length > 60) ctx.addIssue({ code: "custom", message: "Máximo de 60 cidades" });
    return cities;
  }),
  evidence: z.enum(keys<Evidence>(EVIDENCE), "Escolha a comprovação"),
}).superRefine((v, ctx) => {
  const bad = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  if (!isFractional(v.unit)) for (const k of ["quantity", "min_order_qty"] as const) if (v[k] !== null && !Number.isInteger(v[k])) bad(k, "Esta unidade só aceita número inteiro");
  if (v.min_price !== null && v.asking_price !== null && v.min_price > v.asking_price) bad("min_price", "Não pode ser maior que o preço pedido");
  if (v.min_order_qty !== null && v.quantity !== null && v.min_order_qty > v.quantity) bad("min_order_qty", "Não pode ser maior que a quantidade");
  if (v.manufactured_on && v.expires_on && v.manufactured_on >= v.expires_on) bad("expires_on", "A validade vem depois da fabricação");
});

export const lotMoveSchema = z.object({
  id: z.string().uuid(), from: z.enum(keys<LotStatus>(LOT_STATUS)), to: z.enum(keys<LotStatus>(LOT_STATUS)), note: z.string().trim().max(1000, "Máximo de 1.000 letras"),
});

export const lotStoreSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2, "Informe o nome do produto").max(200, "Máximo de 200 caracteres"),
  description: optionalText(4000),
  base_price: money.refine((v) => v !== null && v > 0, "Informe o preço para o lojista"),
  suggested_retail_price: price,
  min_order_qty: quantity,
  accepts_offers: z.string().optional().transform((v) => v === "on"),
});

export const simulationSchema = z.object({ title: z.string().trim().min(2, "Dê um nome à simulação").max(120, "Máximo de 120 letras"), lot_id: optionalId });
