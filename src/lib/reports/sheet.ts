import writeExcelFile, { type SheetData } from "write-excel-file/node";
import type { Cell, CellKind, Report } from "./build";

const FORMAT: Partial<Record<CellKind, string>> = { money: '"R$" #,##0.00', int: "#,##0", qty: "#,##0.###", percent: "0.0%", date: "dd/mm/yyyy" };
const WIDTH: Record<CellKind, number> = { text: 24, money: 18, int: 12, qty: 14, date: 14, percent: 14 };

function cell(value: Cell, kind: CellKind) {
  if (value === null || value === "") return null;
  // Texto sempre como texto: nome que começa com "=" não vira fórmula.
  if (typeof value === "string") return kind === "date" ? { value: new Date(value), type: Date, format: FORMAT.date } : { value, type: String };
  // Quantidade inteira sem a vírgula solta do formato com decimais.
  return { value, type: Number, format: kind === "qty" && Number.isInteger(value) ? FORMAT.int : FORMAT[kind] };
}

/** Planilha com os mesmos números da tela: valores como número e datas como data, prontos para somar e filtrar. */
export async function reportSheet(r: Report, lines: string[]): Promise<Buffer> {
  const last = r.columns.length - 1;
  const data = [
    [{ value: r.title, type: String, fontWeight: "bold" as const, fontSize: 14 }], ...[...lines, ...r.notes].map((value) => [{ value, type: String }]), [],
    r.columns.map((c) => ({ value: c.label, type: String, fontWeight: "bold" as const, backgroundColor: "#0a0a0a", textColor: "#ffffff", align: c.kind === "text" ? ("left" as const) : ("right" as const) })),
    ...r.rows.map((row) => row.cells.map((v, i) => cell(v, r.columns[i]!.kind))),
    ...(r.totals ? [r.totals.map((v, i) => { const c = cell(v, i ? r.columns[i]!.kind : "text"); return c ? { ...c, fontWeight: "bold" as const, topBorderStyle: "thin" as const } : { value: undefined, topBorderStyle: "thin" as const }; })] : []),
  ];
  return writeExcelFile(data as SheetData, { sheet: r.title.slice(0, 31), columns: r.columns.map((c, i) => ({ width: i === 0 && last > 1 ? 34 : WIDTH[c.kind] })) }).toBuffer();
}
