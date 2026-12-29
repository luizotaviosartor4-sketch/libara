"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, Field, Input } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import type { Audience } from "@/lib/acquisition";

/** Planilha com os filtros da tela. O motivo e quem baixou ficam registrados antes de o arquivo sair. */
export function ExportButton({ audience, count }: { audience: Audience; count: number }) {
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  return (
    <>
      <Button type="button" variant="outlineInverted" onClick={() => { setError(""); setOpen(true); }}>Exportar</Button>
      {open && (
        <Sheet title="Exportar para planilha" subtitle={`${count.toLocaleString("pt-BR")} ${count === 1 ? "contato" : "contatos"}, com os filtros da tela`} onClose={() => setOpen(false)}>
          <form method="post" action={`/api/leads?${params}`} noValidate className="space-y-4 text-neutral-900"
            onSubmit={(e) => { if (reason.trim().length < 5) { e.preventDefault(); setError("Escreva o motivo"); } else setTimeout(() => setOpen(false), 300); }}>
            <input type="hidden" name="audience" value={audience} />
            <p className="text-sm leading-relaxed text-neutral-700">A planilha tem dados pessoais. Seu nome, o motivo e a data ficam registrados. Quem pediu para não ser contatado sai marcado e sem telefone nem e-mail.</p>
            <Field label="Para que você precisa da planilha" htmlFor="reason" error={error}><Input id="reason" name="reason" maxLength={300} value={reason} placeholder="Reunião de planejamento da semana" onChange={(e) => { setReason(e.target.value); setError(""); }} aria-invalid={Boolean(error)} /></Field>
            <Button size="lg" className="w-full">Baixar planilha</Button>
          </form>
        </Sheet>
      )}
    </>
  );
}
