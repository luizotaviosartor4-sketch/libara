/**
 * Cria o primeiro acesso da equipe (depois, use Equipe → Novo acesso no sistema).
 *
 *   npm run staff:create -- --email admin@libara.com.br --name "Seu Nome" --role ceo
 *
 * Perfis: ceo | coo | cco | manager | sales | inventory | finance | admin (técnico)
 * O papel é gravado em app_metadata (só a service role consegue definir), e o trigger
 * public.handle_new_user cria o perfil de funcionário. A senha é gerada e exibida uma vez;
 * peça para a pessoa trocá-la em "Esqueci minha senha".
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";

const ROLES = ["ceo", "coo", "cco", "manager", "sales", "inventory", "finance", "admin"] as const;

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    role: { type: "string", default: "ceo" },
  },
});

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY em .env.local");
if (!values.email || !values.name) throw new Error('Uso: --email x@y.com --name "Nome" [--role ceo]');
if (!ROLES.includes(values.role as (typeof ROLES)[number])) throw new Error(`Papel inválido. Use: ${ROLES.join(", ")}`);

const password = randomBytes(12).toString("base64url") + "9a";
const supabase = createClient(url, key, { auth: { persistSession: false } });

const { data, error } = await supabase.auth.admin.createUser({
  email: values.email,
  password,
  email_confirm: true,
  app_metadata: { staff_role: values.role },
  user_metadata: { full_name: values.name },
});
if (error) throw error;

console.log(`\n✔ Funcionário criado: ${data.user.email} (${values.role})`);
console.log(`  Senha provisória: ${password}`);
console.log("  Oriente a pessoa a trocar a senha no primeiro acesso.\n");
