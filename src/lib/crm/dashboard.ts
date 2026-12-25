/** Formato e contas do Dashboard (sem acesso ao banco: testável). */
type Pair = { now: number; before: number };
export type Dashboard = {
  unit: "day" | "week" | "month"; first: string; last: string;
  leads: Pair; contacts: Pair; won: Pair & { value: number }; lost: Pair;
  /** Os campos opcionais vêm da migration os_dashboard_compare. */
  series: { start: string; leads: number; contacts: number; won?: number; leads_before?: number; contacts_before?: number; won_before?: number }[];
  stages: { id: string; name: string; count: number }[];
  segments: { id: string | null; name: string | null; count: number }[];
  lost_reasons: { name: string; count: number }[];
  people: Person[];
};

export type Person = { id: string; name: string; leads: number; contacts: number; passed: number; received: number; won: number; lost: number };

/** Prospecção e fechamento têm contas separadas. Quem cuida do funil inteiro aparece nas duas. */
export function splitTeam(people: Person[]) {
  const closes = (p: Person) => p.received + p.won + p.lost > 0;
  return {
    prospecting: people.filter((p) => p.leads + p.passed > 0 || (p.contacts > 0 && !closes(p))).sort((a, b) => b.passed - a.passed || b.leads - a.leads || b.contacts - a.contacts),
    closing: people.filter(closes).sort((a, b) => b.won - a.won || b.received - a.received),
  };
}

export const PERIODS = [
  { id: "7d", name: "Últimos 7 dias" }, { id: "30d", name: "Últimos 30 dias" },
  { id: "13w", name: "Últimas 13 semanas" }, { id: "12m", name: "Últimos 12 meses" },
] as const;

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** Datas "AAAA-MM-DD" sem passar por fuso: o banco já devolve o dia de Brasília. */
const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export function bucketLabel(start: string, unit: Dashboard["unit"], long = false): string {
  if (unit === "month") return `${MONTHS[Number(start.slice(5, 7)) - 1]}${long ? ` de ${start.slice(0, 4)}` : ""}`;
  return unit === "week" && long ? `Semana de ${dayMonth(start)}` : dayMonth(start);
}

/** Topo do eixo: número redondo, par (para o meio ser inteiro) e nunca menor que o maior valor. */
export function niceMax(max: number): number {
  if (max <= 2) return 2;
  const step = 10 ** Math.floor(Math.log10(max));
  for (const m of [10, 12, 16, 20, 30, 40, 60, 80, 100]) {
    const top = (m * step) / 10;
    if (top >= max && top % 2 === 0) return top;
  }
  return 10 * step;
}

export type Change = { text: string; tone: "up" | "down" | "same" };
/** Variação em %. Sem base de comparação não existe porcentagem: mostra a diferença. */
export function change({ now, before }: Pair, format = (n: number) => n.toLocaleString("pt-BR")): Change {
  if (now === before) return { text: "0%", tone: "same" };
  const tone = now > before ? "up" : "down";
  if (!before) return { text: `+${format(now)}`, tone };
  const pct = Math.round(((now - before) / before) * 100);
  return { text: pct === 0 ? (tone === "up" ? "<1%" : "-<1%") : `${pct > 0 ? "+" : ""}${pct.toLocaleString("pt-BR")}%`, tone };
}

/** Participação arredondada: valores iguais mostram sempre a mesma porcentagem. */
export function share(value: number, total: number): string {
  if (!value || !total) return "0%";
  const pct = Math.round((value / total) * 100);
  return pct === 0 ? "<1%" : pct === 100 && value < total ? ">99%" : `${pct}%`;
}

/** Curva suave numa área de 100 × 100 que passa por todos os pontos e nunca inventa picos entre eles. */
export function smoothPath(values: number[], max: number): string {
  const n = values.length;
  const step = n > 1 ? 100 / (n - 1) : 0;
  const y = values.map((v) => 100 - (v / max) * 100);
  const f = (v: number) => Number(v.toFixed(2));
  if (n === 1) return `M0,${f(y[0]!)}L100,${f(y[0]!)}`;
  const d = y.slice(1).map((v, i) => v - y[i]!);
  // Inclinação em cada ponto; em topos e vales é zero (interpolação monótona).
  const m = y.map((_, i) => (i === 0 ? d[0]! : i === n - 1 ? d[n - 2]! : d[i - 1]! * d[i]! <= 0 ? 0 : (2 * d[i - 1]! * d[i]!) / (d[i - 1]! + d[i]!)));
  return `M0,${f(y[0]!)}` + d.map((_, i) => `C${f((i + 1 / 3) * step)},${f(y[i]! + m[i]! / 3)} ${f((i + 2 / 3) * step)},${f(y[i + 1]! - m[i + 1]! / 3)} ${f((i + 1) * step)},${f(y[i + 1]!)}`).join("");
}

/** Vendas fechadas entre as negociações encerradas. Sem encerradas, não há o que calcular. */
export const winRate = (won: number, lost: number) => (won + lost ? Math.round((won / (won + lost)) * 100) : null);

/** Resposta de dashboard_sales(): vendas confirmadas no período. */
export type SalesDashboard = {
  unit: Dashboard["unit"]; first: string; last: string; revenue: Pair; sales: Pair; customers: number;
  /** Nulo quando falta o custo de algum item ou a pessoa não pode ver custo. */
  profit: number | null; items_total: number;
  series: { start: string; revenue: number; revenue_before: number; sales: number; sales_before: number }[];
  products: { id: string; name: string; value: number; quantity: number; unit: string | null }[];
  top_customers: { id: string; name: string; value: number; sales: number }[];
  people: { id: string | null; name: string; value: number; sales: number }[];
};
