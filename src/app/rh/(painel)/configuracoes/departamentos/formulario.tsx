"use client";

import { CaixaSelecao, Campo, Entrada } from "@/components/ui/campos";
import { FormularioSimples } from "@/components/rh/formulario-simples";
import { salvarDepartamento } from "../acoes-cadastros";

export function FormularioDepartamento({ departamento }: { departamento?: { id: string; nome: string; ativo: boolean } }) {
  return (
    <FormularioSimples key={departamento?.id ?? "novo"} acao={salvarDepartamento.bind(null, departamento?.id ?? null)} limparAoCriar={!departamento} rotuloEnviar={departamento ? "Salvar alterações" : "Cadastrar"}>
      {(e) => (
        <>
          <Campo rotulo="Nome" nome="nome" erros={e.nome} obrigatorio>
            <Entrada id="nome" name="nome" defaultValue={departamento?.nome} />
          </Campo>
          <CaixaSelecao name="ativo" defaultChecked={departamento?.ativo ?? true} rotulo="Departamento ativo" />
        </>
      )}
    </FormularioSimples>
  );
}
