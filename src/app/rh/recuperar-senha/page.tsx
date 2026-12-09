"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Aviso } from "@/components/ui/basicos";
import { Campo, Entrada } from "@/components/ui/campos";
import { BotaoEnviar } from "@/components/ui/enviar";
import { ESTADO_INICIAL } from "@/lib/estado-acao";
import { recuperarSenha } from "../acoes-auth";
import { LayoutAcesso } from "../layout-acesso";

export default function RecuperarSenha() {
  const [estado, acao] = useActionState(recuperarSenha, ESTADO_INICIAL);
  return (
    <LayoutAcesso titulo="Recuperar senha" descricao="Enviaremos um link para criar uma nova senha.">
      <form action={acao} className="space-y-4">
        {estado.mensagem && <Aviso tipo={estado.ok ? "sucesso" : "erro"}>{estado.mensagem}</Aviso>}
        <Campo rotulo="E-mail" nome="email">
          <Entrada id="email" name="email" type="email" autoComplete="username" required />
        </Campo>
        <BotaoEnviar className="w-full" textoEnviando="Enviando…">
          Enviar link
        </BotaoEnviar>
        <p className="text-center text-sm">
          <Link href="/rh/entrar" className="text-marinho-700 hover:underline">
            Voltar para o login
          </Link>
        </p>
      </form>
    </LayoutAcesso>
  );
}
