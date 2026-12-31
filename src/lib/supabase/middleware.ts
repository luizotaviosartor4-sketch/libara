import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { HOME, kindOf } from "@/lib/auth/permissions";

/** Áreas que exigem login. A autorização fina (perfil/permissão) é feita nos layouts e no RLS. */
const PROTECTED_PREFIXES = ["/admin", "/conta", "/fornecedor"];
/** Páginas de autenticação: quem já está logado é enviado para a sua área. */
const AUTH_PAGES = ["/entrar", "/cadastro"];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    // Sem Supabase nada funciona: qualquer rota leva à página que explica o que falta.
    if (request.nextUrl.pathname === "/configuracao-pendente") return response;
    return NextResponse.redirect(new URL("/configuracao-pendente", request.url));
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Não colocar lógica entre createServerClient e getClaims(): é aqui que a sessão vencida é renovada.
  // getClaims confere a assinatura do token com a chave pública do projeto, sem ir ao servidor a cada tela.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  const path = request.nextUrl.pathname;

  if (!user && PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/entrar";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", path + request.nextUrl.search);
    return redirectWithCookies(loginUrl, response);
  }

  if (user && AUTH_PAGES.includes(path)) {
    const target = request.nextUrl.clone();
    target.pathname = HOME[kindOf(user.app_metadata)];
    target.search = "";
    return redirectWithCookies(target, response);
  }

  return response;
}

/** Redireciona preservando cookies de sessão renovados. */
function redirectWithCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((c) => redirect.cookies.set(c));
  return redirect;
}
