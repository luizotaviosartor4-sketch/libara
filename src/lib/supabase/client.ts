"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

/** Cliente Supabase para componentes de navegador (sessão do usuário, sujeito a RLS). */
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
