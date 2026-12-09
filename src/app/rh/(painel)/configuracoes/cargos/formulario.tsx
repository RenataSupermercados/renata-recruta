"use client";

import { AreaTexto, CaixaSelecao, Campo, Entrada, Selecao } from "@/components/ui/campos";
import { FormularioSimples } from "@/components/rh/formulario-simples";
import { salvarCargo } from "../acoes-cadastros";

export type Cargo = {
  id: string;
  nome: string;
  departamento_id: string | null;
  descricao: string | null;
  atividades: string | null;
  escolaridade: string | null;
  ativo: boolean;
};

export function FormularioCargo({ cargo, departamentos }: { cargo?: Cargo; departamentos: { id: string; nome: string }[] }) {
  return (
    <FormularioSimples key={cargo?.id ?? "novo"} acao={salvarCargo.bind(null, cargo?.id ?? null)} rotuloEnviar={cargo ? "Salvar alterações" : "Cadastrar cargo"}>
      {(e) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome do cargo" nome="nome" erros={e.nome} obrigatorio>
              <Entrada id="nome" name="nome" defaultValue={cargo?.nome} placeholder="Ex.: Operador de Caixa" />
            </Campo>
            <Campo rotulo="Departamento" nome="departamento_id" erros={e.departamento_id}>
              <Selecao id="departamento_id" name="departamento_id" defaultValue={cargo?.departamento_id ?? ""}>
                <option value="">—</option>
                {departamentos.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome}
                  </option>
                ))}
              </Selecao>
            </Campo>
          </div>
          <Campo rotulo="Descrição" nome="descricao" erros={e.descricao} ajuda="Sugerida ao abrir vagas deste cargo.">
            <AreaTexto id="descricao" name="descricao" defaultValue={cargo?.descricao ?? ""} />
          </Campo>
          <Campo rotulo="Principais atividades" nome="atividades" erros={e.atividades}>
            <AreaTexto id="atividades" name="atividades" defaultValue={cargo?.atividades ?? ""} />
          </Campo>
          <Campo rotulo="Escolaridade exigida" nome="escolaridade" erros={e.escolaridade}>
            <Entrada id="escolaridade" name="escolaridade" defaultValue={cargo?.escolaridade ?? ""} />
          </Campo>
          <CaixaSelecao name="ativo" defaultChecked={cargo?.ativo ?? true} rotulo="Cargo ativo" />
        </>
      )}
    </FormularioSimples>
  );
}
