import { z } from "zod";
import { isFractional, isValidEan, parseQty, UNITS } from "../products";
import { optionalId, optionalText } from "./admin";
import { money } from "./leads";

const quantity = z.string().transform((v, ctx) => {
  const n = parseQty(v);
  if (n !== null && (Number.isNaN(n) || n > 99_999_999)) {
    ctx.addIssue({ code: "custom", message: "Quantidade inválida. Exemplo: 10" });
    return z.NEVER;
  }
  return n;
});
const digits = z.string().transform((v) => v.replace(/[\s.-]/g, "") || null);

export const productSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do produto").max(200, "Máximo de 200 caracteres"),
  sku: z.string().trim().max(40, "Máximo de 40 caracteres").regex(/^[A-Za-z0-9._/-]*$/, "Use só letras sem acento, números, ponto e hífen"),
  category_id: optionalId,
  brand: optionalText(80).optional(),
  base_price: money.refine((v) => v !== null && v > 0, "Informe o preço de venda"),
  suggested_retail_price: money,
  cost: money.optional(),
  unit: z.enum(UNITS.map(([code]) => code) as [string, ...string[]], "Escolha a unidade"),
  min_order_qty: quantity.refine((v) => v === null || v > 0, "Use um número maior que zero"),
  min_stock: quantity,
  ean: digits.refine((v) => v === null || isValidEan(v), "Código de barras inválido"),
  ncm: digits.refine((v) => v === null || /^\d{8}$/.test(v), "O NCM tem 8 números"),
  short_description: optionalText(200),
  description: optionalText(4000),
}).superRefine((v, ctx) => {
  if (isFractional(v.unit)) return;
  for (const key of ["min_order_qty", "min_stock"] as const) {
    if (v[key] !== null && !Number.isInteger(v[key])) ctx.addIssue({ code: "custom", path: [key], message: "Esta unidade só aceita número inteiro" });
  }
}).transform((v) => ({ ...v, allow_fraction: isFractional(v.unit) }));

export const productSupplierSchema = z.object({
  supplier_id: z.string().uuid("Escolha o fornecedor"),
  cost_price: money,
  supplier_sku: optionalText(60),
  min_quantity: quantity.refine((v) => v === null || v > 0, "Use um número maior que zero"),
  lead_time_days: z.string().trim().refine((v) => /^\d{0,3}$/.test(v), "Use só números, até 999").transform((v) => (v ? Number(v) : null)),
  is_preferred: z.string().optional().transform((v) => v === "on"),
});

const percent = z.number({ error: "Desconto inválido" }).gt(0, "O desconto precisa ser maior que zero");
/** Oferta e "leve mais, pague menos" de um produto. "cap" é o maior desconto que a LIBARA aceita. */
export const offerSchema = (cap: number, today: string) => {
  const p = percent.max(cap, `O maior desconto aceito é ${cap}%`);
  return z.object({
    offer: z.object({ percent: p, until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida").refine((d) => d >= today, "Escolha hoje ou uma data depois").nullable() }).nullable(),
    breaks: z.array(z.object({ quantity: z.number({ error: "Quantidade inválida" }).gt(1, "A quantidade precisa ser maior que 1").max(9_999_999, "Quantidade muito alta"), percent: p })).max(4, "No máximo 4 faixas")
      .superRefine((rows, ctx) => {
        const sorted = [...rows].sort((a, b) => a.quantity - b.quantity);
        sorted.forEach((r, i) => {
          const before = sorted[i - 1];
          if (before && r.quantity === before.quantity) ctx.addIssue({ code: "custom", message: "Há duas faixas com a mesma quantidade" });
          else if (before && r.percent <= before.percent) ctx.addIssue({ code: "custom", message: "Quem leva mais precisa ter um desconto maior" });
        });
      }),
  });
};
