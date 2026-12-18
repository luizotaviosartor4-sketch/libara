import { Badge } from "@/components/ui";
import type { CatalogItem } from "@/lib/catalog";

export const AVAILABILITY_LABEL = {
  in_stock: "Em estoque",
  low_stock: "Últimas unidades",
  out_of_stock: "Esgotado",
} as const;

export function Availability({ value }: { value: CatalogItem["availability"] }) {
  const tone = value === "in_stock" ? "green" : value === "low_stock" ? "amber" : "red";
  return <Badge tone={tone}>{AVAILABILITY_LABEL[value]}</Badge>;
}
