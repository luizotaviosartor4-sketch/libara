/**
 * Leitura centralizada das variáveis de ambiente.
 * Variáveis obrigatórias ausentes não derrubam o build: a aplicação mostra a página
 * /configuracao-pendente explicando o que configurar.
 */
// Na Vercel, o domínio de produção já vem pronto; NEXT_PUBLIC_SITE_URL só é preciso para outro endereço.
const vercelDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const env = {
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || (vercelDomain ? `https://${vercelDomain}` : "http://localhost:3000"),
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
};

export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey);
}

export function requireServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY não configurada (veja .env.example).");
  }
  return key;
}
