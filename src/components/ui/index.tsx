import Link from "next/link";
import { forwardRef } from "react";
import { cn } from "@/lib/utils/format";

/* -----------------------------------------------------------------------------
   Componentes base padronizados (botão, campos, cartão, alerta, selo).
   ----------------------------------------------------------------------------- */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline" | "outlineInverted";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-accent-500 text-navy-950 font-semibold hover:bg-accent-400 shadow-sm shadow-accent-500/20",
  secondary: "bg-navy-900 text-white hover:bg-navy-800",
  outline: "border border-neutral-300 bg-white text-neutral-800 hover:border-neutral-400 hover:bg-neutral-50",
  outlineInverted: "border border-navy-600 bg-transparent text-white hover:border-navy-500 hover:bg-navy-900",
  ghost: "text-neutral-700 hover:bg-neutral-100",
  danger: "bg-red-600 text-white hover:bg-red-700",
};
const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-150",
    "active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    sizes[size],
    className,
  );
}

export const Button = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }
>(function Button({ variant, size, className, ...props }, ref) {
  return <button ref={ref} className={buttonClass(variant, size, className)} {...props} />;
});

export function ButtonLink({
  href,
  variant,
  size,
  className,
  children,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

export const inputClass = cn(
  "block w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm text-neutral-900",
  "placeholder:text-neutral-400 transition-colors",
  "focus:border-accent-500 focus:outline-none focus:ring-4 focus:ring-accent-500/15",
  "aria-[invalid=true]:border-red-500 aria-[invalid=true]:focus:ring-red-500/15",
  "disabled:bg-neutral-100 disabled:text-neutral-500",
);

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn(inputClass, className)} {...props} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, ...props }, ref) {
    return <select ref={ref} className={cn(inputClass, "pr-8", className)} {...props} />;
  },
);

export function Field({
  label,
  htmlFor,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-neutral-700">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-xs font-medium text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-neutral-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("rounded-[var(--radius-card)] border border-neutral-200 bg-white shadow-sm", className)}>
      {children}
    </div>
  );
}

const alertTones = {
  info: "border-accent-100 bg-accent-50 text-navy-800",
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  error: "border-red-200 bg-red-50 text-red-900",
} as const;

export function Alert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: keyof typeof alertTones;
  title?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-lg border px-4 py-3 text-sm", alertTones[tone], className)}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={cn(title && "mt-1", "leading-relaxed")}>{children}</div>}
    </div>
  );
}

const badgeTones = {
  neutral: "bg-neutral-100 text-neutral-700",
  blue: "bg-accent-50 text-accent-700",
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-800",
  red: "bg-red-50 text-red-700",
} as const;

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof badgeTones; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", badgeTones[tone])}>
      {children}
    </span>
  );
}

/**
 * Marca LIBARA: "libara" em minúsculas, peso forte, com o quadrado verde inclinado
 * no lugar do pingo do "i" (recriada a partir da logo oficial).
 * inverted = sobre fundo escuro (texto branco).
 */
export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <span
      role="img"
      aria-label="libara"
      className={cn(
        "relative inline-flex select-none items-end font-brand text-[1.65rem] font-bold leading-none tracking-[-0.045em]",
        inverted ? "text-white" : "text-navy-950",
        className,
      )}
    >
      <span aria-hidden>l</span>
      <span aria-hidden className="relative ml-[0.1em]">
        ı
        <span className="absolute -left-[0.06em] -top-[0.2em] h-[0.27em] w-[0.27em] -rotate-[14deg] rounded-[0.04em] bg-accent-500" />
      </span>
      <span aria-hidden>bara</span>
    </span>
  );
}
