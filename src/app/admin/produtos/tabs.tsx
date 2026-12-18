import { Tabs } from "@/components/admin";

export function CatalogTabs({ active }: { active: "produtos" | "categorias" | "marcas" }) {
  return (
    <Tabs active={active} items={[
      { key: "produtos", label: "Produtos", href: "/admin/produtos" },
      { key: "categorias", label: "Categorias", href: "/admin/produtos/categorias" },
      { key: "marcas", label: "Marcas", href: "/admin/produtos/marcas" },
    ]} />
  );
}
