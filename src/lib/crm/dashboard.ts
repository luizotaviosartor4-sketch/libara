/** Formato e contas do Dashboard (sem acesso ao banco: testável). */
type Pair = { now: number; before: number };
export type Dashboard = {
  unit: "day" | "week" | "month"; first: string; last: string;
  leads: Pair; contacts: Pair; won: Pair & { value: number }; lost: Pair;
  series: { start: string; leads: number; contacts: number }[];
  stages: { id: string; name: string; count: number }[];
  segments: { id: string | null; name: string | null; count: number }[];
  lost_reasons: { name: string; count: number }[];
  people: { id: string; name: string; leads: number; contacts: number; won: number }[];
};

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

export function delta({ now, before }: Pair): string {
  const d = now - before;
  return d === 0 ? "Igual ao período anterior" : `${Math.abs(d).toLocaleString("pt-BR")} ${d > 0 ? "a mais" : "a menos"} que no período anterior`;
}

/** Vendas fechadas entre as negociações encerradas. Sem encerradas, não há o que calcular. */
export const winRate = (won: number, lost: number) => (won + lost ? Math.round((won / (won + lost)) * 100) : null);
