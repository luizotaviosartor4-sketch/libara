import { z } from "zod";

/* -----------------------------------------------------------------------------
   Validação do catálogo, dos preços e do cadastro comercial do cliente.
   O banco valida de novo (CHECKs, enums, RLS); aqui as mensagens ficam claras.
   ----------------------------------------------------------------------------- */

/** Converte "1.234,56", "1234,56", "1234.56" ou "R$ 12" em número. Vazio → null. Inválido → NaN. */
export function parseDecimal(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).replace(/R\$|%|\s/g, "").trim();
  if (s === "") return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return Number.NaN;
  return Number(s);
}

/** Número para exibir em campo de formulário no padrão brasileiro (12,5 / 1234,56). */
export function decimalInput(value: number | string | null | undefined, digits = 2): string {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: digits, useGrouping: false });
}

/** Mesma regra do banco (public.slugify): minúsculas, sem acento, hífens. */
export function slugify(text: string): string {
  return text
    .replace(/ª/g, "a")
    .replace(/º/g, "o")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Especificações técnicas: pares nome/valor vindos do formulário → objeto ordenado, sem vazios. */
export function buildSpecs(keys: unknown[], values: unknown[]): Record<string, string> {
  const out: Record<string, string> = {};
  keys.forEach((k, i) => {
    const key = String(k ?? "").trim().slice(0, 60);
    const value = String(values[i] ?? "").trim().slice(0, 200);
    if (key && value && Object.keys(out).length < 40) out[key] = value;
  });
  return out;
}

/* ----------------------------- campos reutilizáveis ----------------------------- */

const emptyToNull = (v: unknown) => (v === undefined || (typeof v === "string" && v.trim() === "") ? null : v);

const money = (label: string) =>
  z.preprocess(
    parseDecimal,
    z.number({ message: `Informe ${label}` }).refine(Number.isFinite, `${label} inválido`).refine((n) => n >= 0, `${label} não pode ser negativo`)
      .refine((n) => n <= 9_999_999_999, `${label} muito alto`),
  );
const optionalMoney = (label: string) =>
  z.preprocess(
    parseDecimal,
    z.number().refine(Number.isFinite, `${label} inválido`).refine((n) => n >= 0, `${label} não pode ser negativo`).nullable(),
  );
const percent = (label = "Percentual") =>
  z.preprocess(
    parseDecimal,
    z.number({ message: `Informe o ${label.toLowerCase()}` }).refine(Number.isFinite, `${label} inválido`)
      .refine((n) => n > 0 && n < 100, `${label} deve ficar entre 0 e 100`),
  );
const int = (label: string, min = 0) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : Number(v)),
    z.number({ message: `Informe ${label}` }).int(`${label} deve ser inteiro`).min(min, `${label}: mínimo ${min}`).max(1_000_000),
  );
const optionalInt = (label: string, min = 0) =>
  z.preprocess(
    (v) => (v === null || v === undefined || (typeof v === "string" && v.trim() === "") ? null : Number(v)),
    z.number().int(`${label} deve ser inteiro`).min(min, `${label}: mínimo ${min}`).max(10_000_000).nullable(),
  );
const optionalText = (max: number) =>
  z.preprocess(emptyToNull, z.string().trim().max(max, `Máximo de ${max} caracteres`).nullable());
const optionalUuid = z.preprocess(emptyToNull, z.string().uuid().nullable());
const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());
const optionalDate = z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida").nullable());
const optionalDateTime = z.preprocess(
  emptyToNull,
  z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Data/hora inválida").nullable(),
);

/* ----------------------------------- catálogo ----------------------------------- */

export const productSchema = z
  .object({
    sku: z.string().trim().min(2, "Informe o SKU").max(40).regex(/^[A-Za-z0-9._\-/]+$/, "Use letras, números, ponto, hífen ou barra"),
    name: z.string().trim().min(3, "Informe o nome").max(200),
    slug: optionalText(90),
    short_description: optionalText(300),
    description: optionalText(10_000),
    category_id: optionalUuid,
    brand_id: optionalUuid,
    base_price: money("o preço de tabela"),
    suggested_retail_price: optionalMoney("Preço sugerido"),
    min_stock: int("o estoque mínimo"),
    unit: z.string().trim().min(1).max(10).default("un"),
    min_order_qty: int("a quantidade mínima", 1),
    order_multiple: int("o múltiplo de venda", 1),
    weight_grams: optionalInt("Peso"),
    length_cm: optionalMoney("Comprimento"),
    width_cm: optionalMoney("Largura"),
    height_cm: optionalMoney("Altura"),
    ean: z.preprocess(emptyToNull, z.string().trim().regex(/^\d{8,14}$/, "EAN/GTIN com 8 a 14 dígitos").nullable()),
    ncm: z.preprocess(
      (v) => (typeof v === "string" ? emptyToNull(v.replace(/\D/g, "")) : v),
      z.string().regex(/^\d{8}$/, "NCM com 8 dígitos").nullable(),
    ),
    is_featured: checkbox,
    launched_at: optionalDate,
    active: checkbox,
  })
  .refine((p) => p.suggested_retail_price === null || p.suggested_retail_price >= p.base_price, {
    path: ["suggested_retail_price"],
    message: "O preço sugerido de revenda deve ser maior ou igual ao preço de tabela",
  });
export type ProductInput = z.infer<typeof productSchema>;

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Informe o nome").max(80),
  slug: optionalText(90),
  parent_id: optionalUuid,
  description: optionalText(500),
  sort_order: int("a ordem"),
  active: checkbox,
});

export const brandSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome").max(80),
  slug: optionalText(90),
  is_own_brand: checkbox,
  active: checkbox,
});

/* ------------------------------------ preços ------------------------------------ */

export const tierSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(40),
  description: optionalText(200),
  discount_percent: z.preprocess(
    parseDecimal,
    z.number({ message: "Informe o desconto" }).refine((n) => Number.isFinite(n) && n >= 0 && n < 100, "Desconto entre 0 e 99,99%"),
  ),
  min_order_amount: optionalMoney("Pedido mínimo"),
  payment_terms_days: int("o prazo", 0),
  free_shipping_threshold: optionalMoney("Frete grátis"),
  active: checkbox,
});

export const priceListSchema = z
  .object({
    name: z.string().trim().min(2, "Informe o nome").max(80),
    description: optionalText(300),
    valid_from: optionalDate,
    valid_to: optionalDate,
    active: checkbox,
  })
  .refine((p) => !p.valid_from || !p.valid_to || p.valid_to >= p.valid_from, {
    path: ["valid_to"],
    message: "O fim da vigência deve ser depois do início",
  });

export const priceListItemSchema = z.object({
  price_list_id: z.string().uuid(),
  sku: z.string().trim().min(1, "Informe o SKU").max(40),
  price: money("o preço"),
});

export const discountRuleSchema = z
  .object({
    name: z.string().trim().min(2, "Informe o nome").max(100),
    description: optionalText(300),
    is_promotion: checkbox,
    scope: z.enum(["all", "category", "brand", "product"]),
    category_id: optionalUuid,
    brand_id: optionalUuid,
    product_sku: optionalText(40),
    target: z.enum(["all", "tier", "customer"]),
    tier_id: optionalUuid,
    customer_id: optionalUuid,
    discount_percent: percent("Desconto"),
    min_quantity: int("a quantidade mínima", 1),
    starts_at: optionalDateTime,
    ends_at: optionalDateTime,
    active: checkbox,
  })
  .superRefine((r, ctx) => {
    if (r.scope === "category" && !r.category_id) ctx.addIssue({ code: "custom", path: ["category_id"], message: "Escolha a categoria" });
    if (r.scope === "brand" && !r.brand_id) ctx.addIssue({ code: "custom", path: ["brand_id"], message: "Escolha a marca" });
    if (r.scope === "product" && !r.product_sku) ctx.addIssue({ code: "custom", path: ["product_sku"], message: "Informe o SKU do produto" });
    if (r.target === "tier" && !r.tier_id) ctx.addIssue({ code: "custom", path: ["tier_id"], message: "Escolha o nível" });
    if (r.target === "customer" && !r.customer_id) ctx.addIssue({ code: "custom", path: ["customer_id"], message: "Escolha o cliente" });
    if (r.starts_at && r.ends_at && r.ends_at <= r.starts_at)
      ctx.addIssue({ code: "custom", path: ["ends_at"], message: "O fim deve ser depois do início" });
  });
export type DiscountRuleInput = z.infer<typeof discountRuleSchema>;

export const quantityBreakSchema = z
  .object({
    applies_to: z.enum(["all", "category", "product"]),
    category_id: optionalUuid,
    product_sku: optionalText(40),
    min_quantity: int("a quantidade mínima", 2),
    discount_percent: percent("Desconto"),
  })
  .superRefine((q, ctx) => {
    if (q.applies_to === "category" && !q.category_id) ctx.addIssue({ code: "custom", path: ["category_id"], message: "Escolha a categoria" });
    if (q.applies_to === "product" && !q.product_sku) ctx.addIssue({ code: "custom", path: ["product_sku"], message: "Informe o SKU" });
  });

/* ----------------------------------- clientes ----------------------------------- */

export const customerCommercialSchema = z.object({
  customer_id: z.string().uuid(),
  tier_id: optionalUuid,
  price_list_id: optionalUuid,
  assigned_seller_id: optionalUuid,
  credit_limit: money("o limite de crédito"),
});

export const customerNoteSchema = z.object({
  customer_id: z.string().uuid(),
  note: z.string().trim().min(2, "Escreva a anotação").max(2000),
});

export const buyerInviteSchema = z.object({
  customer_id: z.string().uuid(),
  full_name: z.string().trim().min(3, "Informe o nome").max(120),
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  phone: z.preprocess(
    (v) => (typeof v === "string" ? emptyToNull(v.replace(/\D/g, "")) : v),
    z.string().refine((v) => v.length === 10 || v.length === 11, "Telefone com DDD").nullable(),
  ),
});
