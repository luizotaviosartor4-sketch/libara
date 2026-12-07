import type { Metadata } from "next";
import Link from "next/link";
import { PasswordForms } from "../password-forms";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function ForgotPasswordPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-navy-950">Recuperar senha</h1>
      <p className="mt-2 text-sm text-neutral-600">Informe o e-mail da conta para receber um link de redefinição.</p>
      <PasswordForms mode="request" />
      <p className="mt-6 text-sm">
        <Link href="/entrar" className="font-medium text-accent-700 hover:underline">Voltar ao login</Link>
      </p>
    </div>
  );
}
