import type { FieldDef } from "./entities";

const spParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** Data/hora no fuso de Brasília no formato do input datetime-local. */
export function toSPLocal(d: Date): string {
  const p = Object.fromEntries(spParts.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function todaySP(): string {
  return toSPLocal(new Date()).slice(0, 10);
}

/** Valor do banco → texto do campo do formulário. */
export function toFormValue(f: FieldDef, v: unknown): string {
  if (v === null || v === undefined) return "";
  if (f.type === "bool") return v ? "true" : "false";
  if (f.type === "list") return Array.isArray(v) ? v.join(", ") : "";
  if (f.type === "date") return v === "today" ? todaySP() : String(v).slice(0, 10);
  if (f.type === "datetime") return toSPLocal(v === "now" ? new Date() : new Date(String(v)));
  if (["int", "decimal", "money", "percent"].includes(f.type)) {
    const n = Number(v);
    return Number.isFinite(n) ? String(n).replace(".", ",") : "";
  }
  return String(v);
}

/**
 * Linhas de uma consulta com relações embutidas. O cliente do Supabase não é tipado neste projeto
 * e infere relações N:1 como listas; em tempo de execução elas chegam como objeto (ou null).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function rows<T = any>(data: unknown): T[] {
  return (data ?? []) as T[];
}
