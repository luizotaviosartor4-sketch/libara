import { ButtonLink, Logo } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="brand-surface grid min-h-dvh place-items-center p-6 text-center text-white">
      <div>
        <Logo size="lg" inverted motion="intro" />
        <h1 className="mt-10 text-2xl font-semibold">Página não encontrada</h1>
        <p className="mt-2 text-sm text-navy-100">O endereço pode ter mudado ou o registro não existe mais.</p>
        <ButtonLink href="/" className="mt-6">Ir para o início</ButtonLink>
      </div>
    </main>
  );
}
