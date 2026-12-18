import Link from "next/link";
import { forwardRef } from "react";
import { cn } from "@/lib/utils/format";
import { inputClass } from "@/components/ui";

/* Componentes de página/formulário do painel administrativo. */

export type ActionState = { ok?: boolean; error?: string; errors?: Record<string, string>; message?: string };

export function PageHeader({ title, description, actions, back }: {
  title: string; description?: string; actions?: React.ReactNode; back?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {back && <Link href={back.href} className="text-sm text-neutral-500 hover:text-navy-950">← {back.label}</Link>}
        <h1 className={cn("text-2xl font-semibold tracking-tight text-navy-950", back && "mt-1")}>{title}</h1>
        {description && <p className="mt-1 text-sm text-neutral-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Tabs({ items, active }: { items: { key: string; label: string; href: string }[]; active: string }) {
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-neutral-200">
      {items.map((t) => (
        <Link key={t.key} href={t.href} aria-current={active === t.key ? "page" : undefined}
          className={cn("shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            active === t.key ? "border-accent-600 text-accent-700" : "border-transparent text-neutral-500 hover:text-neutral-800")}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return <textarea ref={ref} className={cn(inputClass, "min-h-24", className)} {...props} />;
  },
);

export function Checkbox({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex items-start gap-2.5 text-sm text-neutral-700">
      <input type="checkbox" name={name} defaultChecked={defaultChecked}
        className="mt-0.5 h-4 w-4 rounded border-neutral-300 accent-accent-600" />
      <span>
        {label}
        {hint && <span className="block text-xs text-neutral-500">{hint}</span>}
      </span>
    </label>
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (state.error) return <p role="alert" className="text-sm font-medium text-red-600">{state.error}</p>;
  if (state.ok && state.message) return <p role="status" className="text-sm font-medium text-accent-700">{state.message}</p>;
  return null;
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-neutral-300 bg-white p-10 text-center">
      <p className="font-medium text-navy-950">{title}</p>
      {children && <div className="mt-1 text-sm text-neutral-500">{children}</div>}
    </div>
  );
}

export function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">{children}</table>
    </div>
  );
}
export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <th className={cn("bg-neutral-50 px-4 py-3 text-xs font-medium uppercase tracking-wide text-neutral-500", className)}>{children}</th>;
}
export function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={cn("px-4 py-3 align-top", className)}>{children}</td>;
}
