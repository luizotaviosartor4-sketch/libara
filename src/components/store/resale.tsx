"use client";

import { ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils/format";

/** A regra que o fornecedor pôs na mercadoria, sem dizer quem ele é. */
export function ResaleNote({ rule, className }: { rule: string; className?: string }) {
  return (
    <p className={cn("flex items-start gap-2 text-sm leading-snug text-neutral-800", className)}>
      <ShieldAlert aria-hidden className="mt-px h-4 w-4 shrink-0 text-amber-700" /><span className="min-w-0 break-words">{rule}</span>
    </p>
  );
}

/** O aceite do lojista. Vale para os textos que estão na tela: o banco compara um a um. */
export function ResaleConsent({ rules, checked, onChange, missing }: { rules: string[]; checked: boolean; onChange: (on: boolean) => void; missing: boolean }) {
  if (!rules.length) return null;
  return (
    <div className={cn("space-y-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-inset transition", missing ? "ring-2 ring-red-600" : "ring-amber-200")}>
      <h3 className="text-sm font-semibold text-navy-950">{rules.length === 1 ? "Regra de revenda" : "Regras de revenda"}</h3>
      <ul className="space-y-2">{rules.map((r) => <li key={r}><ResaleNote rule={r} /></li>)}</ul>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-amber-200 pt-3 text-sm font-medium text-navy-950">
        <input type="checkbox" name="regra" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-invalid={missing} className="h-5 w-5 shrink-0 accent-navy-950" />
        <span>Li e vou cumprir {rules.length === 1 ? "esta regra" : "estas regras"}</span>
      </label>
    </div>
  );
}
