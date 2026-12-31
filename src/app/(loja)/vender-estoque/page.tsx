import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ClipboardCheck, Handshake, Search } from "lucide-react";
import { Alert, buttonClass, Card, HeroArt } from "@/components/ui";
import { SupplyScene } from "@/components/ui/supply-scene";
import { getSession } from "@/lib/auth/session";
import { captureOpen } from "@/lib/store-data";
import { createClient } from "@/lib/supabase/server";
import { SupplierForm } from "./form";

export const metadata: Metadata = { title: "Venda seu estoque parado", description: "Transforme estoque sem giro em possibilidade de caixa. Conte o que você tem e a LIBARA procura lojistas interessados." };

const STEPS = [
  { icon: ClipboardCheck, title: "Você conta o que tem", text: "Produto, quantidade, condição e quanto gostaria de receber." },
  { icon: Search, title: "A LIBARA analisa", text: "Conferimos os dados e procuramos lojistas que compram esse tipo de mercadoria." },
  { icon: Handshake, title: "Você decide", text: "Toda proposta passa por você. Nada é vendido sem a sua aprovação." },
];

export default async function SellStockPage() {
  const [open, categories, session] = await Promise.all([captureOpen("supplier"), (await createClient()).rpc("public_categories"), getSession()]);
  // Quem já é fornecedor oferece pela área dele, sem repetir o cadastro.
  if (session?.profile.kind === "supplier") redirect("/fornecedor/oferecer");
  return (
    <div className="space-y-6 lg:space-y-8">
      <section className="hero lg:!py-14">
        <HeroArt />
        <div className="relative grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="stagger-list">
            <p className="text-sm font-medium text-accent-500">Para indústrias, distribuidores e atacadistas</p>
            <h1 className="mt-3 text-[1.9rem] font-bold leading-[1.14] sm:text-[2.75rem]">Transforme estoque sem giro em possibilidade de caixa</h1>
            <p className="mt-4 max-w-xl leading-relaxed text-navy-100">Excedente, fora de linha ou parado há meses: a LIBARA procura lojistas para a mercadoria que está ocupando espaço.</p>
            {open && <a href="#formulario" className={buttonClass("primary", "lg", "mt-6")}>Oferecer meu estoque</a>}
          </div>
          <div className="hidden rounded-3xl bg-white p-4 lg:block"><SupplyScene className="w-full" /></div>
        </div>
      </section>
      <Card className="grid gap-6 p-6 sm:grid-cols-3 lg:p-8">
        {STEPS.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex gap-4 sm:block">
            <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy-950 text-accent-500"><Icon className="h-5 w-5" /></span>
            <div className="sm:mt-4"><h2 className="font-semibold text-navy-950">{title}</h2><p className="mt-1 text-sm leading-relaxed text-neutral-600">{text}</p></div>
          </div>
        ))}
      </Card>
      <div id="formulario" className="mx-auto max-w-3xl scroll-mt-20">
        {open ? <SupplierForm categories={categories.data ?? []} /> : <Alert title="Formulário fechado no momento">Volte em breve para oferecer o seu estoque.</Alert>}
      </div>
      <p className="mx-auto max-w-3xl text-center text-xs leading-relaxed text-neutral-600">O envio não garante compra, preço nem prazo de venda.</p>
    </div>
  );
}
