import { BadgePercent, Boxes, PackageCheck, TrendingUp } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";

/*
 * Página inicial — versão da Etapa 1 (estrutura + categorias reais do banco).
 * Na Etapa 2 entram vitrines de produtos: destaques, mais vendidos, novidades,
 * ofertas e recomendados, todas alimentadas pelo catálogo real.
 */
export default async function HomePage() {
  const supabase = await createClient();
  const { data: categories } = await supabase
    .from("categories")
    .select("id, name, slug")
    .is("parent_id", null)
    .eq("active", true)
    .order("sort_order");

  return (
    <>
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <div aria-hidden className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(55% 60% at 85% 0%, rgba(103,224,145,.18), transparent 65%), radial-gradient(40% 50% at 0% 100%, rgba(255,255,255,.05), transparent 70%)" }} />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-400">Distribuidora B2B · marca própria</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl animate-fade-up">
            Tecnologia para o seu estoque, com preço de distribuidora.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-navy-100">
            Fones, carregadores, cabos, caixas de som e acessórios para celular. Compre online, reponha
            seu estoque com facilidade e amplie sua margem de revenda.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <ButtonLink href="/cadastro" size="lg">Cadastrar minha empresa</ButtonLink>
            <ButtonLink href="/entrar" size="lg" variant="outline" className="border-navy-600 bg-transparent text-white hover:bg-navy-900 hover:border-navy-500">
              Já sou cliente
            </ButtonLink>
          </div>
        </div>
      </section>

      {!!categories?.length && (
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <h2 className="text-xl font-semibold tracking-tight text-navy-950">Categorias</h2>
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {categories.map((c: { id: string; name: string; slug: string }) => (
              <li key={c.id} className="flex h-24 items-end rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm font-medium text-navy-900">
                {c.name}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="border-y border-neutral-200 bg-neutral-50">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {[
            { icon: BadgePercent, title: "Preços para lojistas", text: "Condições por nível de cliente, descontos por quantidade e promoções exclusivas." },
            { icon: Boxes, title: "Reposição simples", text: "Monte o pedido online, acompanhe cada etapa e repita compras pelo histórico." },
            { icon: TrendingUp, title: "Margem de revenda", text: "Produtos com preço competitivo para você revender com melhor margem." },
            { icon: PackageCheck, title: "Marca própria", text: "Linha LIBARA de acessórios tecnológicos com padrão de qualidade." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <Icon className="h-6 w-6 text-accent-700" />
              <h3 className="mt-3 font-semibold text-navy-950">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-neutral-600">{text}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
