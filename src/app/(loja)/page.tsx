import { BadgePercent, Boxes, Handshake, Truck } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";

/* Página pública da LIBARA. As categorias vêm do banco (Configurações → Categorias). */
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
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-400">Distribuidora B2B</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl animate-fade-up">
            A ponte entre quem fornece e quem revende.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-navy-100">
            A LIBARA conecta fornecedores, lojistas e revendedores de diferentes segmentos, encontra
            oportunidades em mercadorias e cuida da negociação e da distribuição.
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
            { icon: Boxes, title: "Vários segmentos", text: "Mercadorias de setores diferentes, conforme a necessidade da sua loja." },
            { icon: BadgePercent, title: "Condições para revenda", text: "Preços e condições negociados para quem compra para revender." },
            { icon: Handshake, title: "Negociação próxima", text: "Uma equipe comercial que entende o que o seu negócio procura." },
            { icon: Truck, title: "Distribuição", text: "Do fornecedor até a sua loja, com cada etapa acompanhada." },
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
