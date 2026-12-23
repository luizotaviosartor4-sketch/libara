/** Unidades de venda. As fracionáveis aceitam quantidades como 2,5. */
export const UNITS = [
  ["un", "Unidade", false], ["par", "Par", false], ["cx", "Caixa", false], ["pct", "Pacote", false], ["kit", "Kit", false],
  ["dz", "Dúzia", false], ["fd", "Fardo", false], ["rl", "Rolo", false], ["kg", "Quilo (kg)", true], ["m", "Metro (m)", true],
  ["m2", "Metro quadrado (m²)", true], ["l", "Litro (L)", true],
] as const;
/** Como a unidade aparece depois do número: singular e plural. */
const WORDS: Record<string, [string, string]> = {
  par: ["par", "pares"], cx: ["caixa", "caixas"], pct: ["pacote", "pacotes"], kit: ["kit", "kits"], dz: ["dúzia", "dúzias"],
  fd: ["fardo", "fardos"], rl: ["rolo", "rolos"], m2: ["m²", "m²"], l: ["L", "L"],
};
export const unitLabel = (unit: string, quantity = 1) => WORDS[unit]?.[Math.abs(quantity) === 1 ? 0 : 1] ?? unit;
export const isFractional = (unit: string) => UNITS.some(([code, , fraction]) => code === unit && fraction);

export const formatQty = (value: number | null | undefined, unit: string) =>
  `${Number(value ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} ${unitLabel(unit, Number(value ?? 0))}`;

/** Margem bruta sobre o preço de venda, em %. Mesmo cálculo da view v_products. */
export function grossMargin(price: number | null, cost: number | null): number | null {
  if (!price || price <= 0 || cost === null || Number.isNaN(price) || Number.isNaN(cost)) return null;
  return Math.round(((price - cost) / price) * 1000) / 10;
}
export const formatPercent = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** "1.000" é mil; "2,5" é dois e meio. Vazio → null; inválido → NaN. */
export function parseQty(value: string): number | null {
  const v = value.trim();
  if (!v) return null;
  return /^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,3})?$/.test(v) ? Number(v.replace(/\./g, "").replace(",", ".")) : NaN;
}

/** Código de barras EAN/UPC/DUN, com dígito verificador. */
export function isValidEan(code: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = [...code].reverse().map(Number);
  return digits.reduce((sum, d, i) => sum + d * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

export const MAX_PHOTOS = 8;
/** Cada foto tem uma versão pequena ao lado: "abc.jpg" e "abc-p.jpg". */
export const thumbPath = (path: string) => path.replace(/(\.\w+)$/, "-p$1");
export const photoUrl = (path: string, small = false) =>
  `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/products/${small ? thumbPath(path) : path}`;
