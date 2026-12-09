"use client";

import { CaixaSelecao, Campo, Entrada } from "@/components/ui/campos";
import { FormularioSimples } from "@/components/rh/formulario-simples";
import { salvarUnidade } from "../acoes-cadastros";

export type Unidade = {
  id: string;
  nome: string;
  codigo: string | null;
  endereco: string | null;
  bairro: string | null;
  cidade: string;
  uf: string;
  cep: string | null;
  telefone: string | null;
  ativa: boolean;
};

export function FormularioUnidade({ unidade }: { unidade?: Unidade }) {
  return (
    <FormularioSimples key={unidade?.id ?? "nova"} acao={salvarUnidade.bind(null, unidade?.id ?? null)} limparAoCriar={!unidade} rotuloEnviar={unidade ? "Salvar alterações" : "Cadastrar unidade"}>
      {(e) => (
        <>
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <Campo rotulo="Nome da unidade" nome="nome" erros={e.nome} obrigatorio>
              <Entrada id="nome" name="nome" defaultValue={unidade?.nome} placeholder="Ex.: Renata Centro" />
            </Campo>
            <Campo rotulo="Código" nome="codigo" erros={e.codigo}>
              <Entrada id="codigo" name="codigo" defaultValue={unidade?.codigo ?? ""} />
            </Campo>
          </div>
          <Campo rotulo="Endereço" nome="endereco" erros={e.endereco} ajuda="Usado nas orientações de entrevista.">
            <Entrada id="endereco" name="endereco" defaultValue={unidade?.endereco ?? ""} />
          </Campo>
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_5rem]">
            <Campo rotulo="Bairro" nome="bairro" erros={e.bairro}>
              <Entrada id="bairro" name="bairro" defaultValue={unidade?.bairro ?? ""} />
            </Campo>
            <Campo rotulo="Cidade" nome="cidade" erros={e.cidade} obrigatorio>
              <Entrada id="cidade" name="cidade" defaultValue={unidade?.cidade} />
            </Campo>
            <Campo rotulo="UF" nome="uf" erros={e.uf} obrigatorio>
              <Entrada id="uf" name="uf" maxLength={2} defaultValue={unidade?.uf} className="uppercase" />
            </Campo>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="CEP" nome="cep" erros={e.cep}>
              <Entrada id="cep" name="cep" defaultValue={unidade?.cep ?? ""} />
            </Campo>
            <Campo rotulo="Telefone" nome="telefone" erros={e.telefone}>
              <Entrada id="telefone" name="telefone" defaultValue={unidade?.telefone ?? ""} />
            </Campo>
          </div>
          <CaixaSelecao name="ativa" defaultChecked={unidade?.ativa ?? true} rotulo="Unidade ativa (aparece nas novas vagas)" />
        </>
      )}
    </FormularioSimples>
  );
}
