import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { lerSessao } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { LayoutAcesso } from "../layout-acesso";
import { CadastroMfa, VerificacaoMfa } from "./formularios";
import { sair } from "../acoes-auth";

export const metadata: Metadata = { title: "Verificação em duas etapas", robots: { index: false } };

export default async function PaginaMfa() {
  const r = await lerSessao();
  if (r.status === "anonimo") redirect("/rh/entrar");
  if (r.status !== "ok") redirect("/rh/sem-acesso");
  if (!r.sessao.precisaMfa) redirect("/rh");

  const supabase = await supabaseServidor();
  const { data } = await supabase.auth.mfa.listFactors();
  const verificado = data?.totp.find((f) => f.status === "verified");

  return (
    <LayoutAcesso
      titulo="Verificação em duas etapas"
      descricao={
        verificado
          ? "Digite o código de 6 números do seu aplicativo autenticador."
          : "Perfis de Administrador e RH precisam de um segundo fator. Configure uma única vez."
      }
    >
      {verificado ? <VerificacaoMfa fatorId={verificado.id} /> : <CadastroMfa />}
      <form action={sair} className="mt-4 text-center">
        <button className="text-sm text-slate-500 hover:underline">Sair</button>
      </form>
    </LayoutAcesso>
  );
}
