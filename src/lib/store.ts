import type { OrderStatus } from "./orders";

/** O que a tela precisa saber para mudar a quantidade. As mesmas regras valem no banco: store_problem(). */
export type Buyable = { id: string; name: string; unit: string; fraction: boolean; min: number; multiple: number };

const round = (n: number) => Math.round(n * 1000) / 1000;
/** Quantidade ao tocar em + ou −. Abaixo da mínima, sai do carrinho. */
export function stepQty(p: Pick<Buyable, "fraction" | "min" | "multiple">, now: number, up: boolean): number {
  if (now <= 0) return up ? firstQty(p) : 0;
  const step = p.fraction ? 1 : Math.max(1, p.multiple);
  const next = round(up ? now + step : now - step);
  return next < p.min ? (up ? firstQty(p) : 0) : next;
}
/** Primeira quantidade: a mínima, arredondada para fechar o múltiplo (mínimo 10, de 6 em 6 → 12). */
export function firstQty(p: Pick<Buyable, "fraction" | "min" | "multiple">): number {
  if (p.fraction) return Math.max(p.min, 0.001);
  const step = Math.max(1, p.multiple);
  return Math.ceil(Math.max(p.min, 1) / step) * step;
}

export type CartItem = {
  id: string; name: string; slug: string; sku: string; unit: string; allow_fraction: boolean; min_order_qty: number; order_multiple: number;
  quantity: number; available: number; cover: string | null; list_price: number | null; unit_price: number | null; line_total: number | null; problem: string | null; resale_rule: string | null;
};
/** Resposta de my_cart(). Nula para quem não é lojista aprovado. */
export type Cart = { items: CartItem[]; subtotal: number; total: number; min_order: number };

export type StoreCategory = { id: string; name: string; slug: string; parent_id: string | null; products: number };
export type CategoryNode = StoreCategory & { total: number; ids: string[]; children: CategoryNode[] };
/** Árvore das categorias com produtos à venda; cada uma soma as de dentro. */
export function categoryNodes(all: StoreCategory[]): CategoryNode[] {
  const known = new Set(all.map((c) => c.id));
  const build = (parent: string | null, seen: ReadonlySet<string>): CategoryNode[] =>
    // Categoria de dentro cuja principal está inativa aparece como principal.
    all.filter((c) => !seen.has(c.id) && (parent === null ? !c.parent_id || !known.has(c.parent_id) : c.parent_id === parent)).map((c) => {
      const children = build(c.id, new Set([...seen, c.id]));
      return { ...c, children, total: c.products + children.reduce((n, x) => n + x.total, 0), ids: [c.id, ...children.flatMap((x) => x.ids)] };
    }).filter((c) => c.total > 0);
  return build(null, new Set());
}

/** O andamento do pedido, nas palavras de quem comprou. */
export const MY_ORDER: Record<OrderStatus, { label: string; tone: "amber" | "blue" | "green" | "neutral"; text: string }> = {
  pending: { label: "Aguardando a LIBARA", tone: "amber", text: "A equipe vai confirmar o frete e o pagamento com você. Nada foi cobrado." },
  confirmed: { label: "Confirmado", tone: "blue", text: "Pedido confirmado. Vamos começar a separar." },
  picking: { label: "Em separação", tone: "blue", text: "Estamos separando a sua mercadoria." },
  ready: { label: "Pronto", tone: "blue", text: "Sua mercadoria está separada." },
  shipped: { label: "Enviado", tone: "blue", text: "Sua mercadoria está a caminho." },
  delivered: { label: "Entregue", tone: "green", text: "Pedido entregue. Obrigado pela compra!" },
  cancelled: { label: "Cancelado", tone: "neutral", text: "Este pedido foi cancelado." },
};

/* ---- Vitrine: ordem, filtros e contas ---- */
export const SORTS = { "": "Recomendados", preco: "Menor preço", "-preco": "Maior preço", novos: "Mais novos", nome: "Nome, de A a Z" } as const;
export type Sort = keyof typeof SORTS;
export type StoreFilters = { ordem: Sort; estoque: boolean; oferta: boolean; favoritos: boolean; marca: string };
/** Lê os filtros do endereço. Valor desconhecido é ignorado. */
export function readFilters(one: (key: string) => string): StoreFilters {
  const ordem = one("ordem");
  return { ordem: Object.hasOwn(SORTS, ordem) ? (ordem as Sort) : "", estoque: one("estoque") === "1", oferta: one("oferta") === "1", favoritos: one("favoritos") === "1", marca: one("marca").slice(0, 80) };
}
/** De volta ao endereço, só com o que está ligado. */
export const filterParams = (f: StoreFilters): Record<string, string> => ({
  ...(f.ordem && { ordem: f.ordem }), ...(f.estoque && { estoque: "1" }), ...(f.oferta && { oferta: "1" }), ...(f.favoritos && { favoritos: "1" }), ...(f.marca && { marca: f.marca }),
});

/** Menor quantidade que alcança "goal" e respeita a mínima e o múltiplo. */
export function stepAbove(p: Pick<Buyable, "fraction" | "min" | "multiple">, goal: number): number {
  if (p.fraction) return Math.max(goal, p.min);
  const step = Math.max(1, p.multiple);
  return Math.max(firstQty(p), Math.ceil(goal / step) * step);
}
/** Quantidades para escolher com um toque: a primeira e alguns múltiplos dela. */
export function quickQty(p: Pick<Buyable, "fraction" | "min" | "multiple">): number[] {
  const first = p.fraction ? Math.max(1, p.min) : firstQty(p);
  return (first === 1 ? [1, 5, 10, 20] : [1, 2, 5, 10].map((n) => first * n)).map(round);
}

/** Quanto sobra na revenda, antes de impostos, taxas e frete. */
export function resale(cost: number, sale: number, quantity: number) {
  const unit = Math.round((sale - cost) * 100) / 100;
  return { unit, total: Math.round(unit * quantity * 100) / 100, percent: sale > 0 ? (unit / sale) * 100 : 0 };
}

/** Os produtos mais recentes de pedidos anteriores, sem repetir. */
export const recentIds = (orders: { order_items: { product_id: string | null }[] }[], max = 12): string[] =>
  [...new Set(orders.flatMap((o) => o.order_items.flatMap((i) => i.product_id ?? [])))].slice(0, max);

/** "Leve mais, pague menos": quantidade a partir da qual vale um preço menor. */
export type Tier = { quantity: number; price: number };
/** Preço de tabela com a oferta e o desconto por quantidade, em cascata como no banco: compute_price(). */
export function offerPrice(list: number, offer: number, amount: number, cap: number) {
  const factor = Math.max((1 - offer / 100) * (1 - amount / 100), 1 - cap / 100);
  return Math.round(list * factor * 100) / 100;
}
