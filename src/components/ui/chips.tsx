import { Check } from "lucide-react";
import { cn } from "@/lib/utils/format";

/** Várias escolhas em etiquetas. Cada marcada vai no formulário com o mesmo "name". */
export function Chips({ name, legend, hint, options, chosen, error }: { name: string; legend: string; hint?: string; options: readonly (readonly [string, string])[]; chosen: readonly string[]; error?: string }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-neutral-700">{legend}</legend>
      {hint && <p className="mt-0.5 text-xs text-neutral-600">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(([value, label]) => (
          <label key={value} className="group cursor-pointer select-none">
            <input type="checkbox" name={name} value={value} defaultChecked={chosen.includes(value)} className="peer sr-only" />
            <span className={cn("flex min-h-10 items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition duration-200 active:scale-95",
              "peer-checked:border-navy-950 peer-checked:bg-navy-950 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-500")}>
              <Check aria-hidden className="-ml-1 hidden h-4 w-4 text-accent-500 group-has-checked:block group-has-checked:animate-pop" />{label}
            </span>
          </label>
        ))}
      </div>
      {error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </fieldset>
  );
}
