import type { Metadata } from "next";
import { MailCheck } from "lucide-react";
import { ButtonLink } from "@/components/ui";

export const metadata: Metadata = { title: "Cadastro enviado" };

export default function SignupSentPage() {
  return (
    <div className="text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-50 text-accent-700">
        <MailCheck className="h-7 w-7" />
      </span>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight text-navy-950">Cadastro recebido</h1>
      <ol className="mx-auto mt-6 max-w-sm space-y-3 text-left text-sm text-neutral-700">
        <li><b>1.</b> Confirme seu e-mail pelo link que enviamos (verifique o spam).</li>
        <li><b>2.</b> Nossa equipe analisa os dados da empresa.</li>
        <li><b>3.</b> Você recebe a aprovação e passa a ver preços e fazer pedidos.</li>
      </ol>
      <ButtonLink href="/entrar" variant="outline" className="mt-8">Ir para o login</ButtonLink>
    </div>
  );
}
