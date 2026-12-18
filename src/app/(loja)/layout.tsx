import Link from "next/link";
import { redirect } from "next/navigation";
import { Heart } from "lucide-react";
import { ButtonLink, Logo } from "@/components/ui";
import { SearchBox } from "@/components/store/search-box";
import { getCategoryTree, getViewer } from "@/lib/catalog";
import { isSupabaseConfigured } from "@/lib/env";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) redirect("/configuracao-pendente");
  const [{ session, viewer }, categories] = await Promise.all([getViewer(), getCategoryTree()]);
  const isCustomer = session?.profile.kind === "customer";

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="sticky top-0 z-30 border-b border-neutral-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="LIBARA — início" className="shrink-0"><Logo /></Link>
          <SearchBox className="hidden flex-1 md:block md:max-w-xl" />
          <nav className="ml-auto flex items-center gap-2">
            {isCustomer && (
              <Link href="/conta/favoritos" aria-label="Favoritos" title="Favoritos"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100">
                <Heart className="h-4 w-4" />
              </Link>
            )}
            {session ? (
              <ButtonLink href={session.profile.kind === "staff" ? "/admin" : "/conta"} variant="secondary" size="sm">
                {session.profile.kind === "staff" ? "Painel" : "Minha conta"}
              </ButtonLink>
            ) : (
              <>
                <ButtonLink href="/entrar" variant="ghost" size="sm">Entrar</ButtonLink>
                <ButtonLink href="/cadastro" size="sm" className="hidden sm:inline-flex">Cadastrar empresa</ButtonLink>
              </>
            )}
          </nav>
        </div>
        <div className="px-4 pb-3 md:hidden"><SearchBox /></div>
        <nav aria-label="Categorias" className="border-t border-neutral-100">
          <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 text-sm sm:px-6">
            <li><Link href="/produtos" className="block whitespace-nowrap px-3 py-2.5 font-medium text-navy-950 hover:text-accent-700">Todos os produtos</Link></li>
            <li><Link href="/produtos?ofertas=1" className="block whitespace-nowrap px-3 py-2.5 font-medium text-accent-700 hover:text-accent-600">Ofertas</Link></li>
            <li><Link href="/produtos?lancamentos=1" className="block whitespace-nowrap px-3 py-2.5 text-neutral-600 hover:text-navy-950">Lançamentos</Link></li>
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/produtos?categoria=${c.slug}`} className="block whitespace-nowrap px-3 py-2.5 text-neutral-600 hover:text-navy-950">{c.name}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      {viewer === "pending" && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
          Seu cadastro está em análise. Os preços aparecem assim que a sua empresa for aprovada.
        </div>
      )}
      <main className="flex-1">{children}</main>
      <footer className="border-t border-neutral-200 bg-neutral-50">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-8 text-sm text-neutral-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Logo className="text-sm" />
          <p>Venda exclusiva para empresas, lojistas e revendedores.</p>
        </div>
      </footer>
    </div>
  );
}
