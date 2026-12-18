import { PageHeader, Tabs } from "@/components/admin";

export function PricingHeader({ active, description }: { active: string; description: string }) {
  return (
    <>
      <PageHeader title="Preços e condições" description={description} />
      <Tabs active={active} items={[
        { key: "niveis", label: "Níveis de cliente", href: "/admin/precos" },
        { key: "tabelas", label: "Tabelas de preço", href: "/admin/precos/tabelas" },
        { key: "descontos", label: "Descontos e promoções", href: "/admin/precos/descontos" },
        { key: "quantidade", label: "Por quantidade", href: "/admin/precos/quantidade" },
        { key: "simulador", label: "Simulador", href: "/admin/precos/simulador" },
      ]} />
    </>
  );
}
