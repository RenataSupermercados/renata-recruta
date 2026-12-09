"use client";

import { useActionState } from "react";
import { Aviso } from "@/components/ui/basicos";
import { AreaTexto, Campo, Selecao } from "@/components/ui/campos";
import { BotaoEnviar } from "@/components/ui/enviar";
import { ESTADO_INICIAL, type EstadoAcao } from "@/lib/estado-acao";

export function FormularioTitular({ acao }: { acao: (e: EstadoAcao, fd: FormData) => Promise<EstadoAcao> }) {
  const [estado, enviar] = useActionState(acao, ESTADO_INICIAL);
  if (estado.ok) return <Aviso tipo="sucesso">{estado.mensagem}</Aviso>;
  return (
    <form action={enviar} className="space-y-4">
      {estado.mensagem && <Aviso tipo="erro">{estado.mensagem}</Aviso>}
      <Campo rotulo="O que você deseja?" nome="tipo" obrigatorio>
        <Selecao id="tipo" name="tipo" defaultValue="" required>
          <option value="" disabled>
            Selecione
          </option>
          <option value="acesso">Receber uma cópia dos meus dados</option>
          <option value="correcao">Corrigir meus dados</option>
          <option value="informacao">Saber como meus dados são tratados</option>
          <option value="revogacao_consentimento">Retirar a autorização do banco de talentos</option>
          <option value="eliminacao">Excluir meus dados e encerrar a candidatura</option>
          <option value="oposicao">Me opor a algum tratamento</option>
        </Selecao>
      </Campo>
      <Campo rotulo="Detalhes (opcional)" nome="descricao">
        <AreaTexto id="descricao" name="descricao" rows={3} maxLength={2000} />
      </Campo>
      <BotaoEnviar variante="secundario" textoEnviando="Enviando…">
        Enviar pedido
      </BotaoEnviar>
    </form>
  );
}
