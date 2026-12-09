import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Papel, Permissao } from "@/lib/auth/permissoes";

export type Sessao = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  aal: "aal1" | "aal2";
  precisaMfa: boolean;
  permissoes: Set<Permissao>;
};

type ResultadoSessao =
  | { status: "anonimo" }
  | { status: "sem_cadastro" }
  | { status: "inativo" }
  | { status: "ok"; sessao: Sessao };

/** Lê a sessão uma vez por requisição. Toda autorização passa por aqui (e pelo RLS no banco). */
export const lerSessao = cache(async (): Promise<ResultadoSessao> => {
  const supabase = await supabaseServidor();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return { status: "anonimo" };

  const { data: usuario } = await supabase
    .from("usuarios")
    .select("id, nome, email, papel, ativo")
    .eq("id", claims.sub)
    .maybeSingle();
  if (!usuario) return { status: "sem_cadastro" };
  if (!usuario.ativo) return { status: "inativo" };

  const aal = claims.aal === "aal2" ? "aal2" : "aal1";
  const { data: mfaObrigatorio } = await supabase.rpc("config_bool", {
    p_chave: "seguranca.mfa_obrigatorio",
    p_padrao: true,
  });
  const privilegiado = usuario.papel === "admin" || usuario.papel === "rh";
  const precisaMfa = privilegiado && mfaObrigatorio !== false && aal !== "aal2";

  let permissoes = new Set<Permissao>();
  if (!precisaMfa) {
    const { data: lista } = await supabase.rpc("minhas_permissoes");
    permissoes = new Set((lista ?? []) as Permissao[]);
  }

  return {
    status: "ok",
    sessao: {
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      papel: usuario.papel as Papel,
      aal,
      precisaMfa,
      permissoes,
    },
  };
});

/** Para páginas do painel: redireciona quem não está logado, sem MFA ou sem cadastro ativo. */
export async function exigirSessao(): Promise<Sessao> {
  const r = await lerSessao();
  if (r.status === "anonimo") redirect("/rh/entrar");
  if (r.status !== "ok") redirect("/rh/sem-acesso");
  if (r.sessao.precisaMfa) redirect("/rh/mfa");
  return r.sessao;
}

export async function exigirPermissaoPagina(...permissoes: Permissao[]): Promise<Sessao> {
  const sessao = await exigirSessao();
  if (!permissoes.every((p) => sessao.permissoes.has(p))) redirect("/rh/sem-permissao");
  return sessao;
}

export class ErroPermissao extends Error {
  constructor(mensagem = "Você não tem permissão para esta ação.") {
    super(mensagem);
    this.name = "ErroPermissao";
  }
}

/** Para Server Actions: lança erro em vez de redirecionar. */
export async function exigirPermissaoAcao(...permissoes: Permissao[]): Promise<Sessao> {
  const r = await lerSessao();
  if (r.status !== "ok" || r.sessao.precisaMfa) throw new ErroPermissao("Sua sessão expirou. Entre novamente.");
  if (!permissoes.every((p) => r.sessao.permissoes.has(p))) throw new ErroPermissao();
  return r.sessao;
}
