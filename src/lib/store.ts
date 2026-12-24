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
  quantity: number; available: number; cover: string | null; list_price: number | null; unit_price: number | null; line_total: number | null; problem: string | null;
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
