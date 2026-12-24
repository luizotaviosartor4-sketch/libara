import { addDays, dayText } from "@/lib/proposals";
import { addMonths, monthName } from "@/lib/intel";

export const REPORT_PERIODS = [
  { id: "mes", name: "Este mês" }, { id: "mes-passado", name: "Mês passado" }, { id: "7d", name: "Últimos 7 dias" }, { id: "30d", name: "Últimos 30 dias" },
  { id: "90d", name: "Últimos 90 dias" }, { id: "ano", name: "Este ano" }, { id: "ano-passado", name: "Ano passado" }, { id: "datas", name: "Escolher datas" },
] as const;
/** Só no financeiro, que olha os vencimentos à frente. */
export const NEXT_30 = { id: "prox-30", name: "Próximos 30 dias" } as const;
export const MAX_DAYS = 731;

export type Period = { id: string; from: string; to: string; /** datas digitadas que não valem */ error?: string };
export const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

export function checkDates(from: string, to: string): string | null {
  if (!isDay(from) || !isDay(to)) return "Preencha as duas datas.";
  if (from < "2000-01-01" || to > "2100-12-31") return "Confira o ano das datas.";
  if (to < from) return "A data final precisa ser depois da inicial.";
  return (Date.parse(to) - Date.parse(from)) / 86_400_000 > MAX_DAYS ? "Escolha um período de até 2 anos." : null;
}

/** "ahead": o período em andamento vai até o último dia, para mostrar o que ainda vai vencer. */
export function readPeriod(id: unknown, from: unknown, to: unknown, today: string, ahead = false): Period {
  const month = `${today.slice(0, 7)}-01`, year = today.slice(0, 4);
  const lastOf = (first: string) => addDays(addMonths(first, 1), -1);
  switch (id) {
    case "mes-passado": { const first = addMonths(month, -1); return { id, from: first, to: lastOf(first) }; }
    case "7d": case "30d": case "90d": return { id, from: addDays(today, 1 - parseInt(id, 10)), to: today };
    case "ano": return { id, from: `${year}-01-01`, to: ahead ? `${year}-12-31` : today };
    case "ano-passado": { const y = Number(year) - 1; return { id, from: `${y}-01-01`, to: `${y}-12-31` }; }
    case "prox-30": if (ahead) return { id, from: today, to: addDays(today, 29) }; break;
    case "datas": {
      const a = typeof from === "string" ? from : "", b = typeof to === "string" ? to : "";
      const error = checkDates(a, b);
      if (!error) return { id, from: a, to: b };
      return { id, from: month, to: ahead ? lastOf(month) : today, ...((a || b) && { error }) };
    }
  }
  return { id: "mes", from: month, to: ahead ? lastOf(month) : today };
}

export function periodText({ from, to }: Pick<Period, "from" | "to">): string {
  if (from === to) return dayText(from);
  if (from.endsWith("-01") && to === addDays(addMonths(from, 1), -1)) return monthName(from, true);
  return `${dayText(from)} a ${dayText(to)}`;
}
