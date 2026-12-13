import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isValidCNPJ, isValidCPF, normalizeDocument } from "@/lib/validation/documents";
import type { EntityDef, FieldDef, RefSource } from "./entities";
import { UF_LIST, companyName } from "./labels";

export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  ok?: boolean;
  message?: string;
  /** O que a pessoa digitou, para refazer o formulário sem perder nada quando há erro. */
  raw?: Record<string, string>;
  attempt?: number;
};

export function rawForm(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  fd.forEach((v, k) => { if (typeof v === "string" && !k.startsWith("$")) out[k] = v; });
  return out;
}

/** Converte "1.234,56", "1234,56" ou "1234.56" em número. */
export function parseNumber(raw: string): number | null {
  const s = raw.trim().replace(/\s|R\$|%/g, "");
  if (!s) return null;
  const normalized = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return NaN;
  return Number(normalized);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Valida e converte o formulário segundo a definição da entidade.
 * Devolve o objeto pronto para gravar ou os erros por campo.
 */
export function parseEntityForm(def: EntityDef, fd: FormData, isNew: boolean) {
  const values: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  for (const f of def.fields) {
    if (f.createOnly && !isNew) continue;
    const raw = f.type === "bool" ? null : String(fd.get(f.name) ?? "").trim();
    const fail = (msg: string) => (errors[f.name] = msg);

    if (f.type === "bool") {
      values[f.name] = fd.get(f.name) === "on";
      continue;
    }
    if (!raw) {
      if (f.required) fail("Campo obrigatório.");
      else values[f.name] = f.type === "list" ? [] : null;
      continue;
    }
    if (f.max && raw.length > f.max) {
      fail(`No máximo ${f.max} caracteres.`);
      continue;
    }

    switch (f.type) {
      case "text":
      case "textarea":
        if (f.required && raw.length < 2) fail("Muito curto.");
        else values[f.name] = raw;
        break;
      case "email":
        if (!EMAIL_RE.test(raw)) fail("E-mail inválido.");
        else values[f.name] = raw.toLowerCase();
        break;
      case "phone": {
        const d = raw.replace(/\D/g, "");
        if (d.length < 10 || d.length > 13) fail("Telefone com DDD, só números.");
        else values[f.name] = d;
        break;
      }
      case "url":
        values[f.name] = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
        break;
      case "document": {
        const d = normalizeDocument(raw);
        if (!(d.length === 11 ? isValidCPF(d) : d.length === 14 ? isValidCNPJ(d) : false)) fail("CNPJ ou CPF inválido.");
        else values[f.name] = d;
        break;
      }
      case "cep": {
        const d = raw.replace(/\D/g, "");
        if (d.length !== 8) fail("CEP com 8 dígitos.");
        else values[f.name] = d;
        break;
      }
      case "uf": {
        const uf = raw.toUpperCase();
        if (!(UF_LIST as readonly string[]).includes(uf)) fail("UF inválida.");
        else values[f.name] = uf;
        break;
      }
      case "int":
      case "decimal":
      case "money":
      case "percent": {
        const n = parseNumber(raw);
        if (n === null || Number.isNaN(n)) fail("Número inválido.");
        else if (f.type === "int" && !Number.isInteger(n)) fail("Use um número inteiro.");
        else if (f.type === "percent" && (n < 0 || n > 100)) fail("Entre 0 e 100.");
        else if ((f.type === "money" || f.type === "percent") && n < 0) fail("Não pode ser negativo.");
        else if (f.min !== undefined && n < f.min) fail(`Precisa ser maior que ${f.min === 0.001 ? "zero" : f.min}.`);
        else values[f.name] = n;
        break;
      }
      case "date":
        if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(raw))) fail("Data inválida.");
        else values[f.name] = raw;
        break;
      case "datetime": {
        // input datetime-local vem sem fuso: interpretamos no horário de Brasília.
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) fail("Data e hora inválidas.");
        else values[f.name] = `${raw}:00-03:00`;
        break;
      }
      case "select":
        if (!f.options || !(raw in f.options)) fail("Opção inválida.");
        else values[f.name] = f.name === "urgency" || f.name === "interest_level" ? Number(raw) : raw;
        break;
      case "list": {
        const items = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 40);
        if (f.name === "states") {
          const bad = items.map((s) => s.toUpperCase()).filter((s) => !(UF_LIST as readonly string[]).includes(s));
          if (bad.length) fail(`UF inválida: ${bad.join(", ")}`);
          else values[f.name] = items.map((s) => s.toUpperCase());
        } else if (items.some((s) => s.length > 60)) fail("Cada item com no máximo 60 caracteres.");
        else values[f.name] = items;
        break;
      }
      case "ref":
        if (!/^[0-9a-f-]{36}$/i.test(raw)) fail("Seleção inválida.");
        else values[f.name] = raw;
        break;
    }
  }

  // Regras que envolvem mais de um campo.
  if (def.key === "procurado" && typeof values.target_unit_price === "number" && typeof values.max_unit_price === "number"
      && values.target_unit_price > values.max_unit_price) {
    errors.target_unit_price = "O preço ideal não pode passar do máximo.";
  }
  if (def.key === "negocio") {
    if (!values.buyer_company_id && !values.seller_company_id) errors.buyer_company_id = "Informe o comprador ou o vendedor.";
    if (values.stage === "lost" && !values.lost_reason) errors.lost_reason = "Informe o motivo da perda.";
  }
  if (def.key === "atividade" && !values.company_id && !values.deal_id) errors.company_id = "Informe a empresa ou o negócio.";
  if (def.key === "indicador" && values.period_start && values.period_end && String(values.period_end) < String(values.period_start)) {
    errors.period_end = "O fim vem depois do início.";
  }
  if (def.key === "mercadoria" && values.stagnant_since && String(values.stagnant_since) > new Date().toISOString().slice(0, 10)) {
    errors.stagnant_since = "Não pode ser no futuro.";
  }

  return { values, errors };
}

/** Traduz erros do banco para mensagens que fazem sentido para quem usa. */
export function dbErrorMessage(error: { code?: string; message: string; details?: string | null }): string {
  switch (error.code) {
    case "23505":
      return error.message.includes("document")
        ? "Já existe uma empresa com este CNPJ/CPF."
        : "Já existe um registro igual a este.";
    case "23514":
      return "Algum campo está com valor fora do permitido. Confira e tente de novo.";
    case "23503":
      return "Este registro está ligado a outros e não pode ser removido ou o vínculo escolhido não existe.";
    case "42501":
      return "Você não tem permissão para esta ação.";
    case "P0001":
      return error.message;
    default:
      return "Não foi possível salvar. Tente de novo em instantes.";
  }
}

export type RefOption = { value: string; label: string };

/** Opções dos campos de vínculo (respeitam o RLS do usuário). */
export async function loadRefOptions(fields: FieldDef[]): Promise<Partial<Record<RefSource, RefOption[]>>> {
  const supabase = await createClient();
  const needed = new Set(fields.filter((f) => f.type === "ref").map((f) => f.ref!));
  const out: Partial<Record<RefSource, RefOption[]>> = {};

  const companies = async (kinds: string[]) => {
    const { data } = await supabase.from("crm_companies").select("id, legal_name, trade_name, city, state, is_demo")
      .in("kind", kinds).order("legal_name").limit(2000);
    return (data ?? []).map((c: { id: string; legal_name: string; trade_name: string | null; city: string | null; state: string | null }) => ({
      value: c.id,
      label: `${companyName(c)}${c.city ? ` — ${c.city}/${c.state ?? ""}` : ""}`,
    }));
  };

  await Promise.all([...needed].map(async (src) => {
    if (src === "companies") out.companies = await companies(["retailer", "supplier", "both"]);
    if (src === "retailers") out.retailers = await companies(["retailer", "both"]);
    if (src === "suppliers") out.suppliers = await companies(["supplier", "both"]);
    if (src === "team") {
      const { data } = await supabase.from("crm_team_members").select("id, name, title").eq("active", true).order("name");
      out.team = (data ?? []).map((m: { id: string; name: string; title: string | null }) => ({ value: m.id, label: m.title ? `${m.name} (${m.title})` : m.name }));
    }
    if (src === "representatives") {
      const { data } = await supabase.from("crm_representatives").select("id, name").eq("active", true).order("name");
      out.representatives = (data ?? []).map((r: { id: string; name: string }) => ({ value: r.id, label: r.name }));
    }
    if (src === "kpis") {
      const { data } = await supabase.from("crm_kpis").select("id, name").eq("active", true).order("name");
      out.kpis = (data ?? []).map((k: { id: string; name: string }) => ({ value: k.id, label: k.name }));
    }
    if (src === "deals") {
      const { data } = await supabase.from("crm_deals").select("id, title, stage").order("created_at", { ascending: false }).limit(500);
      out.deals = (data ?? []).map((d: { id: string; title: string }) => ({ value: d.id, label: d.title }));
    }
  }));
  return out;
}

/** Mostrar dados de demonstração? (?demo=1 na URL) */
export function wantsDemo(sp: { demo?: string }): boolean {
  return sp.demo === "1";
}
