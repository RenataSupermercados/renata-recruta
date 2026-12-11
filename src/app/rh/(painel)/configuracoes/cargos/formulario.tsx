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
  escala: string | null;
  requisitos_obrigatorios: string | null;
  requisitos_desejaveis: string | null;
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
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-marca-950">Modelo para novas vagas</p>
            <p className="mb-3 text-xs text-slate-500">Ao abrir uma vaga deste cargo, estes campos já vêm preenchidos. Na vaga você ajusta à realidade da loja.</p>
            <div className="space-y-4">
              <Campo rotulo="Turno / escala" nome="escala" erros={e.escala}>
                <Entrada id="escala" name="escala" defaultValue={cargo?.escala ?? ""} placeholder="Ex.: 6x1, revezamento de turnos" />
              </Campo>
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo rotulo="Requisitos eliminatórios (um por linha)" nome="requisitos_obrigatorios" erros={e.requisitos_obrigatorios}>
                  <AreaTexto id="requisitos_obrigatorios" name="requisitos_obrigatorios" defaultValue={cargo?.requisitos_obrigatorios ?? ""} />
                </Campo>
                <Campo rotulo="Requisitos desejáveis (um por linha)" nome="requisitos_desejaveis" erros={e.requisitos_desejaveis}>
                  <AreaTexto id="requisitos_desejaveis" name="requisitos_desejaveis" defaultValue={cargo?.requisitos_desejaveis ?? ""} />
                </Campo>
              </div>
            </div>
          </div>
          <CaixaSelecao name="ativo" defaultChecked={cargo?.ativo ?? true} rotulo="Cargo ativo" />
        </>
      )}
    </FormularioSimples>
  );
}
