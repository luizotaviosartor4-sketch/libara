import type { Metadata } from "next";
import { Alert, HeroArt } from "@/components/ui";
import { captureOpen } from "@/lib/store-data";
import { createClient } from "@/lib/supabase/server";
import { PublicCalculator } from "./calculator";
import { BuyerForm } from "./form";

export const metadata: Metadata = { title: "Calculadora de revenda", description: "Calcule o potencial de revenda antes de comprar: custo por unidade, quanto sobra e quanto você investe." };

export default async function ResaleCalculatorPage() {
  const [open, categories] = await Promise.all([captureOpen("buyer"), (await createClient()).rpc("public_categories")]);
  return (
    <div className="space-y-6 lg:space-y-8">
      <section className="hero lg:!py-12">
        <HeroArt />
        <div className="stagger-list relative">
          <p className="text-sm font-medium text-accent-500">Para lojistas e revendedores</p>
          <h1 className="mt-3 max-w-2xl text-[1.9rem] font-bold leading-[1.14] sm:text-[2.75rem]">Calcule o potencial de revenda antes de comprar</h1>
          <p className="mt-4 max-w-xl leading-relaxed text-navy-100">Veja quanto pode sobrar em cada unidade e na compra inteira. Grátis e sem cadastro.</p>
        </div>
      </section>
      <PublicCalculator />
      <div className="mx-auto max-w-3xl">
        {open ? <BuyerForm categories={categories.data ?? []} /> : <Alert title="Cadastro fechado no momento">A calculadora continua funcionando normalmente.</Alert>}
      </div>
    </div>
  );
}
