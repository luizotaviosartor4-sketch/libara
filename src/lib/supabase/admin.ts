import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { env, requireServiceRoleKey } from "@/lib/env";

/**
 * Cliente com service role: IGNORA o RLS. Use somente no servidor e apenas para
 * operações de sistema com checagem explícita antes (ex.: criar funcionário,
 * processar webhook de pagamento, verificar documento duplicado no cadastro).
 */
export function createAdminClient() {
  return createClient<Database>(env.supabaseUrl, requireServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
