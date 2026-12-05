export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const formatBRL = (value: number | string | null | undefined) =>
  value === null || value === undefined ? "—" : brl.format(Number(value));

const dateFmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });
const dateTimeFmt = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
export const formatDate = (v: string | Date | null | undefined) => (v ? dateFmt.format(new Date(v)) : "—");
export const formatDateTime = (v: string | Date | null | undefined) => (v ? dateTimeFmt.format(new Date(v)) : "—");

export function formatPhone(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 10) return d.replace(/^(\d{2})(\d{4})(\d{0,4}).*/, "($1) $2-$3").replace(/-$/, "");
  return d.replace(/^(\d{2})(\d{5})(\d{0,4}).*/, "($1) $2-$3");
}

export function formatCEP(value: string): string {
  return value.replace(/\D/g, "").slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");
}

export const CUSTOMER_STATUS_LABEL = {
  pending: "Aguardando aprovação",
  approved: "Aprovado",
  blocked: "Bloqueado",
  rejected: "Reprovado",
} as const;

export const CUSTOMER_TYPE_LABEL = {
  company: "Empresa",
  retailer: "Lojista",
  reseller: "Revendedor",
} as const;
