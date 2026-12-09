"use client";

import { useFormulario } from "@/components/ui/use-formulario";
import { useEffect, useRef } from "react";
import { Aviso } from "@/components/ui/basicos";
import { AreaTexto, CaixaSelecao, Campo, Entrada, Selecao } from "@/components/ui/campos";
import { BotaoEnviar } from "@/components/ui/enviar";
import type { EstadoAcao } from "@/lib/estado-acao";
import { TIPOS_CONTRATACAO } from "@/lib/validacao/vaga";

export type VagaForm = {
  titulo: string;
  cargo_id: string;
  unidade_id: string;
  departamento_id: string | null;
  quantidade: number;
  gestor_id: string | null;
  recrutador_id: string | null;
  data_abertura: string;
  data_encerramento: string | null;
  tipo_contratacao: string;
  jornada: string | null;
  horario: string | null;
  escala: string | null;
  salario: number | null;
  salario_divulgar: boolean;
  beneficios: string | null;
  requisitos_obrigatorios: string | null;
  requisitos_desejaveis: string | null;
  experiencia: string | null;
  escolaridade: string | null;
  conhecimentos: string | null;
  atividades: string | null;
  descricao: string | null;
};

type Opcao = { id: string; nome: string };
type CargoOpcao = Opcao & { departamento_id: string | null; descricao: string | null; atividades: string | null; escolaridade: string | null };

export function FormularioVaga({
  acao,
  vaga,
  cargos,
  unidades,
  departamentos,
  gestores,
  recrutadores,
  hoje,
}: {
  acao: (e: EstadoAcao, fd: FormData) => Promise<EstadoAcao>;
  vaga?: VagaForm;
  cargos: CargoOpcao[];
  unidades: Opcao[];
  departamentos: Opcao[];
  gestores: Opcao[];
  recrutadores: Opcao[];
  hoje: string;
}) {
  const { estado, aoEnviar, pendente } = useFormulario(acao);
  // Leva a pessoa até a mensagem de erro, que fica no topo do formulário.
  useEffect(() => {
    if (estado.mensagem && !estado.ok) document.getElementById("erro-formulario")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [estado]);
  const e = estado.erros ?? {};
  const form = useRef<HTMLFormElement>(null);

  /** Ao escolher o cargo, preenche campos vazios com o cadastro do cargo. */
  function aoEscolherCargo(id: string) {
    const c = cargos.find((x) => x.id === id);
    const f = form.current;
    if (!c || !f) return;
    const preencher = (nome: string, valor: string | null) => {
      const el = f.elements.namedItem(nome) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
      if (el && !el.value && valor) el.value = valor;
    };
    preencher("titulo", c.nome);
    preencher("descricao", c.descricao);
    preencher("atividades", c.atividades);
    preencher("escolaridade", c.escolaridade);
    preencher("departamento_id", c.departamento_id);
  }

  const v = vaga;
  return (
    <form ref={form} onSubmit={aoEnviar} className="space-y-8" noValidate>
      {estado.mensagem && !estado.ok && (
        <div id="erro-formulario">
          <Aviso tipo="erro">{estado.mensagem}</Aviso>
        </div>
      )}

      <section className="space-y-4">
        <h2 className="font-semibold text-marinho-950">Identificação</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Campo rotulo="Cargo" nome="cargo_id" erros={e.cargo_id} obrigatorio>
            <Selecao id="cargo_id" name="cargo_id" defaultValue={v?.cargo_id ?? ""} onChange={(ev) => aoEscolherCargo(ev.target.value)}>
              <option value="" disabled>
                Selecione
              </option>
              {cargos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo rotulo="Título da vaga" nome="titulo" erros={e.titulo} obrigatorio ajuda="Aparece no portal e gera o link (ex.: /vagas/operador-de-caixa).">
            <Entrada id="titulo" name="titulo" defaultValue={v?.titulo} />
          </Campo>
          <Campo rotulo="Unidade" nome="unidade_id" erros={e.unidade_id} obrigatorio>
            <Selecao id="unidade_id" name="unidade_id" defaultValue={v?.unidade_id ?? ""}>
              <option value="" disabled>
                Selecione
              </option>
              {unidades.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo rotulo="Departamento ou setor" nome="departamento_id" erros={e.departamento_id}>
            <Selecao id="departamento_id" name="departamento_id" defaultValue={v?.departamento_id ?? ""}>
              <option value="">—</option>
              {departamentos.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo rotulo="Gestor responsável" nome="gestor_id" erros={e.gestor_id}>
            <Selecao id="gestor_id" name="gestor_id" defaultValue={v?.gestor_id ?? ""}>
              <option value="">—</option>
              {gestores.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nome}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo rotulo="Responsável pelo recrutamento" nome="recrutador_id" erros={e.recrutador_id}>
            <Selecao id="recrutador_id" name="recrutador_id" defaultValue={v?.recrutador_id ?? ""}>
              <option value="">—</option>
              {recrutadores.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nome}
                </option>
              ))}
            </Selecao>
          </Campo>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold text-marinho-950">Condições</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Campo rotulo="Quantidade de vagas" nome="quantidade" erros={e.quantidade} obrigatorio>
            <Entrada id="quantidade" name="quantidade" type="number" min={1} max={500} defaultValue={v?.quantidade ?? 1} />
          </Campo>
          <Campo rotulo="Data de abertura" nome="data_abertura" erros={e.data_abertura} obrigatorio>
            <Entrada id="data_abertura" name="data_abertura" type="date" defaultValue={v?.data_abertura ?? hoje} />
          </Campo>
          <Campo rotulo="Prazo para encerramento" nome="data_encerramento" erros={e.data_encerramento}>
            <Entrada id="data_encerramento" name="data_encerramento" type="date" defaultValue={v?.data_encerramento ?? ""} />
          </Campo>
          <Campo rotulo="Tipo de contratação" nome="tipo_contratacao" erros={e.tipo_contratacao} obrigatorio>
            <Selecao id="tipo_contratacao" name="tipo_contratacao" defaultValue={v?.tipo_contratacao ?? "clt"}>
              {Object.entries(TIPOS_CONTRATACAO).map(([k, r]) => (
                <option key={k} value={k}>
                  {r}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo rotulo="Jornada de trabalho" nome="jornada" erros={e.jornada}>
            <Entrada id="jornada" name="jornada" defaultValue={v?.jornada ?? ""} placeholder="Ex.: 44h semanais" />
          </Campo>
          <Campo rotulo="Horário de trabalho" nome="horario" erros={e.horario}>
            <Entrada id="horario" name="horario" defaultValue={v?.horario ?? ""} placeholder="Ex.: 14h às 22h20" />
          </Campo>
          <Campo rotulo="Escala" nome="escala" erros={e.escala}>
            <Entrada id="escala" name="escala" defaultValue={v?.escala ?? ""} placeholder="Ex.: 6x1" />
          </Campo>
          <Campo rotulo="Salário (R$)" nome="salario" erros={e.salario}>
            <Entrada id="salario" name="salario" inputMode="decimal" defaultValue={v?.salario != null ? String(v.salario).replace(".", ",") : ""} placeholder="Ex.: 1.850,00" />
          </Campo>
          <div className="flex items-end pb-2">
            <CaixaSelecao name="salario_divulgar" defaultChecked={v?.salario_divulgar ?? false} rotulo="Divulgar salário no portal" />
          </div>
        </div>
        <Campo rotulo="Benefícios" nome="beneficios" erros={e.beneficios}>
          <AreaTexto id="beneficios" name="beneficios" defaultValue={v?.beneficios ?? ""} />
        </Campo>
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold text-marinho-950">Descrição e requisitos</h2>
        <Campo rotulo="Descrição da vaga" nome="descricao" erros={e.descricao} ajuda="Obrigatória para publicar.">
          <AreaTexto id="descricao" name="descricao" rows={4} defaultValue={v?.descricao ?? ""} />
        </Campo>
        <Campo rotulo="Principais atividades" nome="atividades" erros={e.atividades} ajuda="Obrigatório para publicar.">
          <AreaTexto id="atividades" name="atividades" rows={4} defaultValue={v?.atividades ?? ""} />
        </Campo>
        <div className="grid gap-4 md:grid-cols-2">
          <Campo rotulo="Requisitos obrigatórios" nome="requisitos_obrigatorios" erros={e.requisitos_obrigatorios}>
            <AreaTexto id="requisitos_obrigatorios" name="requisitos_obrigatorios" defaultValue={v?.requisitos_obrigatorios ?? ""} />
          </Campo>
          <Campo rotulo="Requisitos desejáveis" nome="requisitos_desejaveis" erros={e.requisitos_desejaveis}>
            <AreaTexto id="requisitos_desejaveis" name="requisitos_desejaveis" defaultValue={v?.requisitos_desejaveis ?? ""} />
          </Campo>
          <Campo rotulo="Experiência necessária" nome="experiencia" erros={e.experiencia}>
            <AreaTexto id="experiencia" name="experiencia" defaultValue={v?.experiencia ?? ""} />
          </Campo>
          <Campo rotulo="Conhecimentos técnicos" nome="conhecimentos" erros={e.conhecimentos}>
            <AreaTexto id="conhecimentos" name="conhecimentos" defaultValue={v?.conhecimentos ?? ""} />
          </Campo>
        </div>
        <Campo rotulo="Escolaridade exigida" nome="escolaridade" erros={e.escolaridade}>
          <Entrada id="escolaridade" name="escolaridade" defaultValue={v?.escolaridade ?? ""} />
        </Campo>
        <Aviso tipo="info">
          Descreva apenas requisitos ligados à função. Não inclua idade, gênero, estado civil, aparência ou outras
          características pessoais: além de discriminatórios, esses critérios não são usados pela plataforma.
        </Aviso>
      </section>

      <div className="flex justify-end gap-3">
        <BotaoEnviar pendente={pendente} tamanho="lg">{vaga ? "Salvar alterações" : "Criar vaga como rascunho"}</BotaoEnviar>
      </div>
    </form>
  );
}
