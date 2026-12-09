"use client";

import Link from "next/link";
import { useFormulario } from "@/components/ui/use-formulario";
import { useEffect, useState } from "react";
import { Aviso } from "@/components/ui/basicos";
import { AreaTexto, CaixaSelecao, Campo, Entrada, Selecao } from "@/components/ui/campos";
import { BotaoEnviar } from "@/components/ui/enviar";
import type { EstadoAcao } from "@/lib/estado-acao";
import { DISPONIBILIDADE_INICIO, ESCOLARIDADES } from "@/lib/validacao/candidatura";

type Props = {
  acao: (estado: EstadoAcao, fd: FormData) => Promise<EstadoAcao>;
  cargo: string;
  vaga: string;
  origem: string;
  tamanhoMaximoMb: number;
};

export function FormularioCandidatura({ acao, cargo, vaga, origem, tamanhoMaximoMb }: Props) {
  const { estado, aoEnviar, pendente } = useFormulario(acao);
  // Leva a pessoa até a mensagem de erro, que fica no topo do formulário.
  useEffect(() => {
    if (estado.mensagem && !estado.ok) document.getElementById("erro-formulario")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [estado]);
  const [erroArquivo, setErroArquivo] = useState<string | null>(null);
  const e = estado.erros ?? {};
  const inv = (campo: string) => (e[campo] ? { "aria-invalid": true as const, "aria-describedby": `${campo}-erro` } : {});

  function verificarArquivo(ev: React.ChangeEvent<HTMLInputElement>) {
    const f = ev.target.files?.[0];
    setErroArquivo(null);
    if (!f) return;
    const ext = f.name.toLowerCase().split(".").pop();
    if (ext !== "pdf" && ext !== "docx") setErroArquivo("Envie o currículo em PDF ou DOCX.");
    else if (f.size > tamanhoMaximoMb * 1024 * 1024) setErroArquivo(`O arquivo ultrapassa ${tamanhoMaximoMb} MB.`);
  }

  return (
    <form onSubmit={aoEnviar} className="space-y-8" noValidate>
      {estado.mensagem && !estado.ok && (
        <div id="erro-formulario">
          <Aviso tipo="erro">{estado.mensagem}</Aviso>
        </div>
      )}

      <fieldset className="space-y-4">
        <legend className="mb-2 text-base font-semibold text-marinho-950">Seus dados</legend>
        <Campo rotulo="Nome completo" nome="nome" erros={e.nome} obrigatorio>
          <Entrada id="nome" name="nome" autoComplete="name" required {...inv("nome")} />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Celular com WhatsApp" nome="telefone" erros={e.telefone} obrigatorio ajuda="Com DDD. Usaremos para contato sobre o processo.">
            <Entrada id="telefone" name="telefone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 91234-5678" required {...inv("telefone")} />
          </Campo>
          <Campo rotulo="E-mail" nome="email" erros={e.email} obrigatorio>
            <Entrada id="email" name="email" type="email" inputMode="email" autoComplete="email" required {...inv("email")} />
          </Campo>
          <Campo rotulo="Cidade" nome="cidade" erros={e.cidade} obrigatorio>
            <Entrada id="cidade" name="cidade" autoComplete="address-level2" required {...inv("cidade")} />
          </Campo>
          <Campo rotulo="Bairro" nome="bairro" erros={e.bairro} ajuda="Opcional. Ajuda a avaliar o deslocamento até a unidade.">
            <Entrada id="bairro" name="bairro" {...inv("bairro")} />
          </Campo>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-base font-semibold text-marinho-950">Vaga</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Cargo pretendido" nome="cargo_exibicao">
            <Entrada id="cargo_exibicao" value={cargo} readOnly disabled />
          </Campo>
          <Campo rotulo="Vaga escolhida" nome="vaga_exibicao">
            <Entrada id="vaga_exibicao" value={vaga} readOnly disabled />
          </Campo>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-base font-semibold text-marinho-950">Formação e experiência</legend>
        <Campo rotulo="Escolaridade" nome="escolaridade" erros={e.escolaridade} obrigatorio>
          <Selecao id="escolaridade" name="escolaridade" defaultValue="" required {...inv("escolaridade")}>
            <option value="" disabled>
              Selecione
            </option>
            {ESCOLARIDADES.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Selecao>
        </Campo>
        <Campo rotulo="Cursos e qualificações" nome="cursos" erros={e.cursos} ajuda="Opcional.">
          <AreaTexto id="cursos" name="cursos" rows={3} {...inv("cursos")} />
        </Campo>
        <Campo rotulo="Experiências profissionais" nome="experiencias" erros={e.experiencias} ajuda="Opcional. Um resumo das últimas experiências; o currículo também será lido.">
          <AreaTexto id="experiencias" name="experiencias" rows={4} {...inv("experiencias")} />
        </Campo>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-base font-semibold text-marinho-950">Disponibilidade</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Disponibilidade de horário" nome="disponibilidade_horario" erros={e.disponibilidade_horario} ajuda="Ex.: manhã e tarde, finais de semana.">
            <Entrada id="disponibilidade_horario" name="disponibilidade_horario" {...inv("disponibilidade_horario")} />
          </Campo>
          <Campo rotulo="Quando pode começar" nome="disponibilidade_inicio" erros={e.disponibilidade_inicio} obrigatorio>
            <Selecao id="disponibilidade_inicio" name="disponibilidade_inicio" defaultValue="" required {...inv("disponibilidade_inicio")}>
              <option value="" disabled>
                Selecione
              </option>
              {DISPONIBILIDADE_INICIO.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Selecao>
          </Campo>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-base font-semibold text-marinho-950">Currículo</legend>
        <Campo
          rotulo="Anexar currículo"
          nome="curriculo"
          erros={erroArquivo ? [erroArquivo] : e.curriculo}
          obrigatorio
          ajuda={`PDF ou DOCX, até ${tamanhoMaximoMb} MB.`}
        >
          <input
            id="curriculo"
            name="curriculo"
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            required
            onChange={verificarArquivo}
            className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-marinho-50 file:px-4 file:py-2 file:font-medium file:text-marinho-800 hover:file:bg-marinho-100"
          />
        </Campo>
        <Campo rotulo="Informações complementares" nome="informacoes" erros={e.informacoes} ajuda="Opcional. Algo mais que queira contar ao RH.">
          <AreaTexto id="informacoes" name="informacoes" rows={3} {...inv("informacoes")} />
        </Campo>
      </fieldset>

      <fieldset className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <legend className="sr-only">Privacidade</legend>
        <p className="text-sm text-slate-700">
          Seus dados serão usados pelo RH do Supermercado Renata somente para este processo seletivo, com base nos
          procedimentos preliminares à contratação (LGPD, art. 7º, V). Não pedimos informações como idade, estado civil,
          religião ou foto, e a decisão é sempre tomada por uma pessoa da equipe.{" "}
          <Link href="/privacidade" target="_blank" className="font-medium text-marinho-700 underline">
            Leia o aviso de privacidade
          </Link>
          .
        </p>
        <CaixaSelecao name="aceite_privacidade" required rotulo={<>Li o aviso de privacidade e estou ciente do uso dos meus dados neste processo seletivo. <span className="text-rose-600">*</span></>} />
        {e.aceite_privacidade && <p className="text-xs font-medium text-rose-600">{e.aceite_privacidade[0]}</p>}
        <CaixaSelecao name="banco_talentos" rotulo="Opcional: autorizo manter meu currículo no banco de talentos para outras vagas, pelo prazo informado no aviso. Posso retirar esta autorização quando quiser." />
      </fieldset>

      {/* Armadilha para robôs: invisível para pessoas */}
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label htmlFor="website">Não preencha</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <input type="hidden" name="origem" value={origem} />

      <BotaoEnviar pendente={pendente} tamanho="lg" className="w-full sm:w-auto" textoEnviando="Enviando candidatura…" disabled={Boolean(erroArquivo)}>
        Enviar candidatura
      </BotaoEnviar>
    </form>
  );
}
