"use client";

import { useActionState } from "react";
import { Aviso } from "@/components/ui/basicos";
import { Campo, Entrada } from "@/components/ui/campos";
import { BotaoEnviar } from "@/components/ui/enviar";
import { ESTADO_INICIAL } from "@/lib/estado-acao";
import { redefinirSenha } from "../acoes-auth";

export function FormularioSenha() {
  const [estado, acao] = useActionState(redefinirSenha, ESTADO_INICIAL);
  return (
    <form action={acao} className="space-y-4">
      {estado.mensagem && <Aviso tipo="erro">{estado.mensagem}</Aviso>}
      <Campo rotulo="Nova senha" nome="senha" ajuda="Mínimo de 10 caracteres, com letras e números.">
        <Entrada id="senha" name="senha" type="password" autoComplete="new-password" minLength={10} required />
      </Campo>
      <Campo rotulo="Confirme a nova senha" nome="confirmacao">
        <Entrada id="confirmacao" name="confirmacao" type="password" autoComplete="new-password" required />
      </Campo>
      <BotaoEnviar className="w-full">Salvar senha</BotaoEnviar>
    </form>
  );
}
