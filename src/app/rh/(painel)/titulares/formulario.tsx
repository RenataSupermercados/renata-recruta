"use client";

import { AreaTexto, Campo, Selecao } from "@/components/ui/campos";
import { FormularioSimples } from "@/components/rh/formulario-simples";
import { responderSolicitacao } from "../configuracoes/acoes-gerais";

export function FormularioResposta({ id, status, resposta }: { id: string; status: string; resposta: string | null }) {
  return (
    <FormularioSimples acao={responderSolicitacao.bind(null, id)} rotuloEnviar="Atualizar">
      {() => (
        <>
          <Campo rotulo="Situação" nome={`status-${id}`}>
            <Selecao id={`status-${id}`} name="status" defaultValue={status}>
              <option value="aberta">Aberta</option>
              <option value="em_andamento">Em andamento</option>
              <option value="concluida">Concluída</option>
              <option value="recusada">Recusada</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Resposta / providência" nome={`resposta-${id}`}>
            <AreaTexto id={`resposta-${id}`} name="resposta" rows={3} defaultValue={resposta ?? ""} />
          </Campo>
        </>
      )}
    </FormularioSimples>
  );
}
