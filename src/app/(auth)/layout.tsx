import Link from "next/link";
import { Logo } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="brand-surface hidden p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Link href="/" className="w-fit" aria-label="LIBARA — início">
          <Logo inverted />
        </Link>
        <div className="max-w-md space-y-5">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            Conectamos fornecedores, lojistas e revendedores.
          </h2>
          <ul className="space-y-3 text-navy-100">
            <li className="flex gap-3"><Dot />Mercadorias de diferentes segmentos em um só lugar</li>
            <li className="flex gap-3"><Dot />Condições comerciais para quem compra para revender</li>
            <li className="flex gap-3"><Dot />Negociação e distribuição acompanhadas de ponta a ponta</li>
          </ul>
        </div>
        <p className="text-xs text-navy-300">Venda exclusiva para empresas, lojistas e revendedores.</p>
      </aside>
      {/* No celular: topo escuro com a marca e o formulário em uma folha clara. */}
      <main className="brand-surface flex flex-col lg:bg-white lg:bg-none">
        <Link href="/" className="mx-auto py-12 lg:hidden" aria-label="LIBARA — início">
          <Logo size="lg" inverted />
        </Link>
        <div className="flex flex-1 flex-col rounded-t-[2rem] bg-white px-5 py-9 sm:px-10 lg:rounded-none">
          <div className="mx-auto flex w-full max-w-xl flex-1 flex-col animate-fade-up lg:justify-center">{children}</div>
        </div>
      </main>
    </div>
  );
}

function Dot() {
  return <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-400" />;
}
