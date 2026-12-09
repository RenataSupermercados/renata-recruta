import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServidor } from "@/lib/supabase/server";

/** Recebe os links de e-mail (convite e recuperação de senha) e cria a sessão. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const proximoBruto = url.searchParams.get("proximo") ?? "/rh";
  // Só permite redirecionar para caminhos internos do painel.
  const proximo = proximoBruto.startsWith("/rh") && !proximoBruto.startsWith("//") ? proximoBruto : "/rh";
  const supabase = await supabaseServidor();

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const tipo = url.searchParams.get("type") as EmailOtpType | null;

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && tipo) {
    ok = !(await supabase.auth.verifyOtp({ type: tipo, token_hash: tokenHash })).error;
  }
  const destino = url.clone();
  destino.search = "";
  if (ok) {
    destino.pathname = tipo === "invite" ? "/rh/redefinir-senha" : proximo;
  } else {
    destino.pathname = "/rh/entrar";
    destino.searchParams.set("erro", "link");
  }
  return NextResponse.redirect(destino);
}
