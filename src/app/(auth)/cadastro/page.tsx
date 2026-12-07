import type { Metadata } from "next";
import Link from "next/link";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Cadastro empresarial" };

export default function SignupPage() {
  return (
    <div className="py-4">
      <h1 className="text-2xl font-semibold tracking-tight text-navy-950">Cadastro empresarial</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Após o envio, nossa equipe analisa os dados e libera seus preços e condições.{" "}
        Já tem conta?{" "}
        <Link href="/entrar" className="font-medium text-accent-700 hover:underline">
          Entrar
        </Link>
      </p>
      <SignupForm />
    </div>
  );
}
