import Link from "next/link";
import { ButtonLink, Logo } from "@/components/ui";
import { getSession } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";
import { redirect } from "next/navigation";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) redirect("/configuracao-pendente");
  const session = await getSession();

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="sticky top-0 z-30 border-b border-neutral-200/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="LIBARA — início"><Logo /></Link>
          <nav className="flex items-center gap-2">
            {session ? (
              <ButtonLink href={session.profile.kind === "staff" ? "/admin" : "/conta"} variant="secondary" size="sm">
                {session.profile.kind === "staff" ? "Painel" : "Minha conta"}
              </ButtonLink>
            ) : (
              <>
                <ButtonLink href="/entrar" variant="ghost" size="sm">Entrar</ButtonLink>
                <ButtonLink href="/cadastro" size="sm">Cadastrar empresa</ButtonLink>
              </>
            )}
          </nav>
        </div>
      </header>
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
