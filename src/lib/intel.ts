/** Inteligência comercial: formato das respostas do banco e textos que explicam cada recomendação. */
export type CustomerRow = {
  id: string; name: string; phone: string | null; seller: string | null; last: string; days: number;
  now: number; before: number; year: number; sales: number; /** dias entre compras; nulo sem histórico suficiente */ every: number | null; fewer: boolean; late: boolean;
};
export type CustomersIntel = { window: number; inactive: number; falling: number; stopped: number; buyers: number; lost: number; year: number; rows: CustomerRow[] };
export type ProductRow = {
  id: string; name: string; unit: string; cover: string | null; available: number | null; stock: number | null; cost_value: number | null; idle: number | null;
  qty: number; value: number | null; qty_before: number | null; value_before: number | null; lead: number | null; cover_days: number | null; buy: number | null;
};
export type ProductsIntel = { window: number; stock: boolean; ending: number; idle: number; sold: number; idle_value: number | null; value: number; rows: ProductRow[] };
export type Goal = { target: number | null; sold: number };
export type GoalsIntel = {
  month: string; today: string; can_edit: boolean; company: Goal;
  people: (Goal & { id: string; name: string })[]; history: (Goal & { month: string })[];
};

export const WINDOWS = [30, 60, 90].map((n) => ({ id: String(n), name: `${n} dias` }));
export const readWindow = (v: unknown) => Number(WINDOWS.find((w) => w.id === v)?.id ?? 60);

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;
export const daysText = (n: number) => plural(n, "dia", "dias");

/** Última compra e o ritmo do cliente, quando há histórico para saber. */
export function rhythmText(c: Pick<CustomerRow, "every" | "days">): string {
  const last = c.days ? `Última compra há ${daysText(c.days)}.` : "Comprou hoje.";
  if (!c.every) return last;
  const every = `Costuma comprar ${c.every === 1 ? "todo dia" : `a cada ${daysText(c.every)}`}`;
  return c.days > c.every ? `${every} e está há ${daysText(c.days)} sem comprar.` : `${last} ${every}.`;
}

export function coverText(p: Pick<ProductRow, "available" | "cover_days">): string {
  if (!p.available || p.available <= 0) return "Acabou";
  return p.cover_days ? `Acaba em cerca de ${daysText(p.cover_days)}` : "Acaba hoje";
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const monthName = (iso: string, year = false) => `${MONTHS[Number(iso.slice(5, 7)) - 1]}${year ? ` de ${iso.slice(0, 4)}` : ""}`;
export function addMonths(iso: string, n: number): string {
  const total = Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1 + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`;
}
/** Mês vindo do endereço ("2026-12"), entre 11 atrás e 2 à frente. */
export function readMonth(value: unknown, today: string): string {
  const now = `${today.slice(0, 7)}-01`;
  const asked = typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? `${value}-01` : now;
  return asked < addMonths(now, -11) || asked > addMonths(now, 2) ? now : asked;
}

export type GoalStatus = {
  phase: "past" | "current" | "future"; /** % da meta, sem limite em 100 */ pct: number; reached: boolean; missing: number;
  /** quanto do mês já passou, em % */ expected: number; /** por dia, contando hoje */ perDay: number | null; /** só a partir do 5º dia */ projected: number | null;
};
export function goalStatus({ target, sold }: { target: number; sold: number }, month: string, today: string): GoalStatus {
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const here = today.slice(0, 7), phase = month.slice(0, 7) < here ? "past" : month.slice(0, 7) > here ? "future" : "current";
  const day = Number(today.slice(8, 10)), missing = Math.max(0, Math.round((target - sold) * 100) / 100), reached = missing === 0;
  return {
    phase, reached, missing, pct: reached ? Math.floor((sold / target) * 100) : Math.min(99, Math.floor((sold / target) * 100)),
    expected: phase === "past" ? 100 : phase === "future" ? 0 : Math.round((day / days) * 100),
    perDay: phase === "current" && !reached ? missing / (days - day + 1) : null,
    projected: phase === "current" && day >= 5 && sold > 0 ? (sold / day) * days : null,
  };
}
