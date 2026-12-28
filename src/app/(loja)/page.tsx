import Link from "next/link";
import { ArrowRight, BadgePercent, Boxes, Calculator, Handshake, PackageOpen, Truck } from "lucide-react";
import { ProductPhoto } from "@/app/admin/produtos/parts";
import { ButtonLink, Card, HeroArt } from "@/components/ui";
import { getSession } from "@/lib/auth/session";
import { categoryNodes, type StoreCategory } from "@/lib/store";
import { storeIsOpen } from "@/lib/store-data";
import { createClient } from "@/lib/supabase/server";

const REASONS = [
  { icon: Boxes, title: "Vários segmentos", text: "Mercadorias de setores diferentes, conforme a necessidade da sua loja." },
  { icon: BadgePercent, title: "Condições para revenda", text: "Preços e condições negociados para quem compra para revender." },
  { icon: Handshake, title: "Negociação próxima", text: "Uma equipe comercial que entende o que o seu negócio procura." },
  { icon: Truck, title: "Distribuição", text: "Do fornecedor até a sua loja, com cada etapa acompanhada." },
];

const DOORS = [
  { href: "/calculadora", icon: Calculator, title: "Quero comprar para revender", text: "Calcule quanto pode sobrar antes de comprar e receba oportunidades para a sua loja." },
  { href: "/vender-estoque", icon: PackageOpen, title: "Tenho estoque parado", text: "Conte o que você tem. A LIBARA procura lojistas para a sua mercadoria." },
];

/* Página pública da LIBARA. Com a loja aberta, mostra as categorias e alguns produtos dela. */
export default async function HomePage() {
  const [session, open] = await Promise.all([getSession(), storeIsOpen()]);
  const supabase = await createClient();
  const [cats, shelf] = open ? await Promise.all([
    supabase.rpc("store_categories"),
    supabase.from("v_catalog").select("id, name, slug, cover_image").neq("availability", "out_of_stock").not("cover_image", "is", null).order("created_at", { ascending: false }).limit(4),
  ]) : [null, null];
  const categories = categoryNodes((cats?.data ?? []) as unknown as StoreCategory[]);
  const store = open || session?.profile.kind === "staff";

  return (
    <div className="space-y-8 lg:space-y-10">
      <section className="hero lg:!py-16">
        <HeroArt />
        <div className="stagger-list relative">
          <p className="text-sm font-medium text-accent-500">Distribuidora para lojistas e revendedores</p>
          <h1 className="mt-3 max-w-2xl text-[2rem] font-bold leading-[1.12] sm:text-5xl">A ponte entre quem fornece e quem revende.</h1>
          <p className="mt-4 max-w-xl leading-relaxed text-navy-100">A LIBARA encontra oportunidades em mercadorias de diferentes segmentos e cuida da negociação e da distribuição até a sua loja.</p>
          <div className="mt-7 flex flex-wrap gap-2.5">
            {store && <ButtonLink href="/loja" size="lg">Ver a loja</ButtonLink>}
            {!session && <><ButtonLink href="/cadastro" size="lg" variant={store ? "outlineInverted" : "primary"}>Cadastrar minha empresa</ButtonLink><ButtonLink href="/entrar" size="lg" variant="outlineInverted">Já sou cliente</ButtonLink></>}
          </div>
        </div>
      </section>

      {Boolean(shelf?.data?.length) && (
        <section>
          <div className="flex items-baseline justify-between gap-3"><h2 className="text-lg font-semibold text-navy-950">Chegou na loja</h2><Link href="/loja" className="text-sm font-medium text-accent-700 hover:underline">Ver tudo</Link></div>
          <ul className="stagger-list mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {shelf!.data!.map((p) => (
              <li key={p.id}><Link href={`/loja/${p.slug}`} className="group block overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]"><ProductPhoto path={p.cover_image} alt="" /><span className="block p-3.5"><span className="line-clamp-2 text-sm font-semibold leading-snug text-navy-950">{p.name}</span></span></Link></li>
            ))}
          </ul>
        </section>
      )}

      {categories.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold text-navy-950">Categorias</h2>
          <ul className="stagger-list mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {categories.map((c) => (
              <li key={c.id}><Link href={`/loja?categoria=${c.slug}`} className="group flex h-full items-end justify-between gap-2 rounded-2xl border border-neutral-200/80 bg-white p-4 pt-8 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]"><span className="min-w-0"><span className="block break-words font-semibold leading-snug text-navy-950">{c.name}</span><span className="text-xs text-neutral-600">{c.total === 1 ? "1 produto" : `${c.total} produtos`}</span></span><ArrowRight aria-hidden className="mb-1 h-4 w-4 shrink-0 text-accent-700 transition group-hover:translate-x-0.5" /></Link></li>
            ))}
          </ul>
        </section>
      )}

      {session?.profile.kind !== "customer" && (
        <ul className="stagger-list grid gap-3 sm:grid-cols-2">
          {DOORS.map(({ href, icon: Icon, title, text }) => (
            <li key={href}><Link href={href} className="group flex h-full items-start gap-4 rounded-2xl border border-neutral-200/80 bg-white p-5 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]">
              <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-500 text-navy-950 transition-transform duration-300 group-hover:-rotate-6"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block font-semibold text-navy-950">{title}</span><span className="mt-1 block text-sm leading-relaxed text-neutral-600">{text}</span></span>
              <ArrowRight aria-hidden className="mt-1 h-5 w-5 shrink-0 text-accent-700 transition-transform group-hover:translate-x-1" />
            </Link></li>
          ))}
        </ul>
      )}

      <Card className="grid gap-6 p-6 sm:grid-cols-2 lg:grid-cols-4 lg:p-8">
        {REASONS.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex gap-4 lg:block">
            <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy-950 text-accent-500"><Icon className="h-5 w-5" /></span>
            <div className="lg:mt-4"><h3 className="font-semibold text-navy-950">{title}</h3><p className="mt-1 text-sm leading-relaxed text-neutral-600">{text}</p></div>
          </div>
        ))}
      </Card>
    </div>
  );
}
