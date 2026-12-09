"use client";

import Link from "next/link";
import { useFormulario } from "@/components/ui/use-formulario";
import { Aviso } from "@/components/ui/basicos";
import { Campo, Entrada } from "@/components/ui/campos";
import { BotaoEnviar } from "@/components/ui/enviar";
import { entrar } from "../acoes-auth";

export function FormularioEntrar({ erroLink }: { erroLink: boolean }) {
  const { estado, aoEnviar, pendente } = useFormulario(entrar);
  return (
    <form onSubmit={aoEnviar} className="space-y-4">
      {erroLink && !estado.mensagem && <Aviso tipo="atencao">O link expirou ou já foi usado. Solicite um novo.</Aviso>}
      {estado.mensagem && <Aviso tipo="erro">{estado.mensagem}</Aviso>}
      <Campo rotulo="E-mail" nome="email">
        <Entrada id="email" name="email" type="email" autoComplete="username" required />
      </Campo>
      <Campo rotulo="Senha" nome="senha">
        <Entrada id="senha" name="senha" type="password" autoComplete="current-password" required />
      </Campo>
      <BotaoEnviar pendente={pendente} className="w-full" textoEnviando="Entrando…">
        Entrar
      </BotaoEnviar>
      <p className="text-center text-sm">
        <Link href="/rh/recuperar-senha" className="text-marinho-700 hover:underline">
          Esqueci minha senha
        </Link>
      </p>
    </form>
  );
}
