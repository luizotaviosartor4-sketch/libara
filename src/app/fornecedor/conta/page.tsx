import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound, MessageCircle } from "lucide-react";
import { SignOutButton } from "@/components/layout/user-menu";
import { buttonClass, Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { requireSupplier } from "@/lib/auth/session";
import { talkUrl } from "@/lib/supplier-data";
import { formatPhone } from "@/lib/utils/format";
import { formatDocument } from "@/lib/validation/documents";

export const metadata: Metadata = { title: "Conta" };

export default async function SupplierAccountPage() {
  const { supplier: s, email, profile } = await requireSupplier();
  const talk = await talkUrl("Olá! Preciso atualizar os dados da minha empresa.");
  const facts: [string, string | null][] = [
    ["Empresa", s.legal_name], ["CNPJ ou CPF", s.document && formatDocument(s.document)], ["Contato", s.contact], ["WhatsApp", s.whatsapp && formatPhone(s.whatsapp)],
    ["Telefone", s.phone && formatPhone(s.phone)], ["E-mail da empresa", s.email], ["Cidade", [s.city, s.state].filter(Boolean).join(" / ") || null],
  ];
  return (
    <div className="space-y-5">
      <PageHeader title={s.name} description={`${profile.full_name ? `${profile.full_name} · ` : ""}${email}`} />
      <Card className="p-5">
        <h2 className="font-semibold text-navy-950">Dados da empresa</h2>
        <dl className="mt-4 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">{facts.map(([k, v]) => <div key={k}><dt className="text-neutral-600">{k}</dt><dd className="mt-0.5 break-words font-medium text-neutral-900">{v || "Não informado"}</dd></div>)}</dl>
        <p className="mt-5 border-t border-neutral-100 pt-4 text-sm text-neutral-600">Para mudar algum dado, fale com a equipe da LIBARA.</p>
        {talk && <a href={talk} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "md", "mt-3")}><MessageCircle aria-hidden className="h-4 w-4" />Falar com a LIBARA</a>}
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
        <Link href="/redefinir-senha" className="inline-flex items-center gap-2 rounded-lg px-3 py-3 text-sm text-neutral-700 hover:bg-neutral-100"><KeyRound aria-hidden className="h-4 w-4" />Trocar minha senha</Link>
        <SignOutButton />
      </Card>
    </div>
  );
}
