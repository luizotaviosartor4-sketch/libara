/** Estado devolvido por Server Actions de formulários do painel. */
export type ActionState = {
  ok?: boolean;
  message?: string;
  error?: string;
  fields?: Record<string, string>;
  /** Valores enviados, para o formulário não perder o que foi digitado quando há erro. */
  values?: Record<string, string>;
};

type DbError = { code?: string; message: string };

/**
 * Traduz erros do banco. As regras de negócio (P0001 / 42501 com texto próprio) já
 * vêm em português das funções SQL; erros genéricos do Postgres não vão para a tela.
 */
export function dbErrorMessage(error: DbError, custom: Partial<Record<"23505" | "23503", string>> = {}): string {
  if (error.code === "23505") return custom["23505"] ?? "Já existe um registro com esses dados.";
  if (error.code === "23503") return custom["23503"] ?? "Este registro está em uso e não pode ser excluído.";
  if (error.code === "42501" && /row-level security|permission denied/i.test(error.message)) {
    return "Você não tem permissão para esta ação.";
  }
  if (error.code === "P0001" || error.code === "42501") return error.message;
  console.error("[db]", error.code, error.message);
  return "Não foi possível salvar. Tente novamente.";
}

/** Campos de texto de um FormData (sem senhas). */
export function textValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) {
    if (typeof v === "string" && !k.startsWith("$") && !k.includes("password")) out[k] = v;
  }
  return out;
}
