import { redirect } from "next/navigation";
import { lerSessao } from "@/lib/auth/dal";
import { LayoutAcesso } from "../layout-acesso";
import { FormularioSenha } from "./formulario";

export default async function RedefinirSenha() {
  const r = await lerSessao();
  if (r.status === "anonimo") redirect("/rh/entrar");
  return (
    <LayoutAcesso titulo="Criar nova senha">
      <FormularioSenha />
    </LayoutAcesso>
  );
}
