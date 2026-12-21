import Link from "next/link";
import { Logo } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative hidden overflow-hidden bg-navy-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background:
              "radial-gradient(60% 50% at 80% 10%, rgba(103,224,145,.22), transparent 60%), radial-gradient(50% 40% at 0% 100%, rgba(103,224,145,.08), transparent 70%)",
          }}
        />
        <Link href="/" className="relative">
          <Logo inverted />
        </Link>
        <div className="relative max-w-md space-y-5">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            Conectamos fornecedores, lojistas e revendedores.
          </h2>
          <ul className="space-y-3 text-navy-100">
            <li className="flex gap-3"><Dot />Mercadorias de diferentes segmentos em um só lugar</li>
            <li className="flex gap-3"><Dot />Condições comerciais para quem compra para revender</li>
            <li className="flex gap-3"><Dot />Negociação e distribuição acompanhadas de ponta a ponta</li>
          </ul>
        </div>
        <p className="relative text-xs text-navy-300">Venda exclusiva para empresas, lojistas e revendedores.</p>
      </aside>
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <Link href="/" className="mb-10 lg:hidden">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center animate-fade-up">{children}</div>
      </main>
    </div>
  );
}

function Dot() {
  return <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-400" />;
}
