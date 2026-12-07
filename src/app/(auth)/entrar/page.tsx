import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; erro?: string }> }) {
  const { next, erro } = await searchParams;
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-navy-950">Entrar na sua conta</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Ainda não compra com a LIBARA?{" "}
        <Link href="/cadastro" className="font-medium text-accent-700 hover:underline">
          Cadastre sua empresa
        </Link>
      </p>
      <LoginForm next={next} linkError={erro === "link" ? "O link expirou ou é inválido. Tente novamente." : undefined} />
    </div>
  );
}
