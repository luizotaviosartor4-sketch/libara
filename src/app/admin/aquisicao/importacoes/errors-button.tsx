"use client";

import { Button } from "@/components/ui";
import { csv } from "@/lib/crm/import";
import { downloadCsv, type RowIssue } from "../../sheet-import";

export type LoggedIssue = RowIssue & { kind: "problem" | "duplicate" | "warning" };
const KIND = { problem: "Precisa de correção", duplicate: "Repetida", warning: "Entrou com aviso" };

/** Planilha com o que não entrou, para corrigir e importar de novo. */
export function ErrorsButton({ issues, file }: { issues: LoggedIssue[]; file: string }) {
  return <Button type="button" size="sm" variant="outline" onClick={() => downloadCsv(`erros-${file.replace(/\.\w+$/, "")}.csv`, csv([["Linha", "Nome", "Situação", "Motivo"], ...issues.map((i) => [i.line, i.name, KIND[i.kind], i.reason])]))}>Baixar lista</Button>;
}
