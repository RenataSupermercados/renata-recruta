"use client";

import { CaixaSelecao, Campo, Entrada, Selecao } from "@/components/ui/campos";
import { FormularioSimples } from "@/components/rh/formulario-simples";
import { NOME_PAPEL, PAPEIS, type Papel } from "@/lib/auth/permissoes";
import { atualizarUsuario, convidarUsuario } from "./acoes";

type Unidade = { id: string; nome: string };

function CamposUnidades({ unidades, marcadas }: { unidades: Unidade[]; marcadas: string[] }) {
  if (!unidades.length) return null;
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-slate-700">Unidades</legend>
      <p className="text-xs text-slate-500">Gestores e entrevistadores só veem vagas e candidatos dessas unidades (ou das vagas em que forem responsáveis).</p>
      <div className="grid gap-1 sm:grid-cols-2">
        {unidades.map((u) => (
          <CaixaSelecao key={u.id} name="unidades" value={u.id} defaultChecked={marcadas.includes(u.id)} rotulo={u.nome} />
        ))}
      </div>
    </fieldset>
  );
}

export function FormularioConvite({ unidades }: { unidades: Unidade[] }) {
  return (
    <FormularioSimples acao={convidarUsuario} rotuloEnviar="Enviar convite" limparAoCriar>
      {(e) => (
        <>
          <Campo rotulo="Nome" nome="nome" erros={e.nome} obrigatorio>
            <Entrada id="nome" name="nome" />
          </Campo>
          <Campo rotulo="E-mail" nome="email" erros={e.email} obrigatorio>
            <Entrada id="email" name="email" type="email" />
          </Campo>
          <Campo rotulo="Perfil" nome="papel" erros={e.papel} obrigatorio>
            <Selecao id="papel" name="papel" defaultValue="">
              <option value="" disabled>
                Selecione
              </option>
              {PAPEIS.map((p) => (
                <option key={p} value={p}>
                  {NOME_PAPEL[p]}
                </option>
              ))}
            </Selecao>
          </Campo>
          <CamposUnidades unidades={unidades} marcadas={[]} />
        </>
      )}
    </FormularioSimples>
  );
}

export function FormularioEdicaoUsuario({ usuario, unidades }: { usuario: { id: string; papel: Papel; ativo: boolean; unidades: string[] }; unidades: Unidade[] }) {
  return (
    <FormularioSimples key={usuario.id} acao={atualizarUsuario.bind(null, usuario.id)} rotuloEnviar="Salvar">
      {() => (
        <>
          <Campo rotulo="Perfil" nome="papel">
            <Selecao id="papel" name="papel" defaultValue={usuario.papel}>
              {PAPEIS.map((p) => (
                <option key={p} value={p}>
                  {NOME_PAPEL[p]}
                </option>
              ))}
            </Selecao>
          </Campo>
          <CaixaSelecao name="ativo" defaultChecked={usuario.ativo} rotulo="Acesso ativo (desmarque para bloquear o login)" />
          <CamposUnidades unidades={unidades} marcadas={usuario.unidades} />
        </>
      )}
    </FormularioSimples>
  );
}
