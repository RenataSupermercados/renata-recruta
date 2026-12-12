"use client";

import { useState } from "react";
import { useFormulario } from "@/components/ui/use-formulario";
import { FormularioSimples } from "@/components/rh/formulario-simples";
import { MensagemAcao } from "@/components/ui/mensagem-acao";
import { AreaTexto, Campo, Selecao } from "@/components/ui/campos";
import { BotaoEnviar } from "@/components/ui/enviar";
import type { EstadoAcao } from "@/lib/estado-acao";
import { CHAVES_NOTA, competenciasDoCargo, formatarMedia, rotuloNota, sugestaoFicha, type ChaveNota } from "@/lib/triagem";

type Acao = (e: EstadoAcao, fd: FormData) => Promise<EstadoAcao>;
type Etapa = { id: string; nome: string; tipo: string };

const ENCERRA = ["reprovado", "banco_talentos", "desistencia"];

export function MoverEtapa({ acao, etapas, etapaAtual }: { acao: Acao; etapas: Etapa[]; etapaAtual: string }) {
  const { estado, aoEnviar, pendente } = useFormulario(acao);
  const [escolhida, setEscolhida] = useState("");
  const exigeMotivo = ENCERRA.includes(etapas.find((e) => e.id === escolhida)?.tipo ?? "");
  return (
    <form onSubmit={aoEnviar} className="space-y-3" noValidate>
      <MensagemAcao estado={estado} />
      <Campo rotulo="Mover para" nome="etapa_id" erros={estado.erros?.etapa_id}>
        <Selecao id="etapa_id" name="etapa_id" value={escolhida} onChange={(e) => setEscolhida(e.target.value)}>
          <option value="">Selecione a etapa</option>
          {etapas
            .filter((e) => e.id !== etapaAtual)
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
        </Selecao>
      </Campo>
      <Campo
        rotulo={exigeMotivo ? "Motivo (obrigatório)" : "Motivo"}
        nome="motivo"
        ajuda={exigeMotivo ? "A decisão é do RH e fica registrada com o motivo (LGPD, art. 20)." : undefined}
      >
        <AreaTexto id="motivo" name="motivo" rows={2} className="min-h-0" />
      </Campo>
      <Campo rotulo="Observação" nome="observacao">
        <AreaTexto id="observacao" name="observacao" rows={2} className="min-h-0" />
      </Campo>
      <div className="flex justify-end">
        <BotaoEnviar pendente={pendente}>Mudar etapa</BotaoEnviar>
      </div>
    </form>
  );
}

export function NovaObservacao({ acao }: { acao: Acao }) {
  return (
    <FormularioSimples acao={acao} rotuloEnviar="Registrar observação" limparAoCriar>
      {() => (
        <Campo rotulo="Nova observação" nome="observacao_livre">
          <AreaTexto id="observacao_livre" name="observacao" rows={2} className="min-h-0" placeholder="Ex.: liguei e não atendeu; retornar amanhã." />
        </Campo>
      )}
    </FormularioSimples>
  );
}

export function FichaAvaliacao({ acao, cargo, notas, observacao, somenteLeitura }: { acao: Acao; cargo: string; notas: Partial<Record<ChaveNota, number>>; observacao: string | null; somenteLeitura: boolean }) {
  const { estado, aoEnviar, pendente } = useFormulario(acao);
  const comp = competenciasDoCargo(cargo);
  const [valores, setValores] = useState<Partial<Record<ChaveNota, number>>>(notas);
  const s = sugestaoFicha(valores, comp);
  const cor = s?.sugestao === "Aprovado" ? "text-emerald-700" : s?.sugestao === "Banco de talentos" ? "text-amber-700" : "text-rose-700";
  return (
    <form onSubmit={aoEnviar} className="space-y-3" noValidate>
      <MensagemAcao estado={estado} />
      <p className="text-xs text-slate-500">
        1 insuficiente · 2 abaixo · 3 adequado · 4 acima do esperado
        {comp.criticas.length > 0 && " · competências marcadas com * exigem nota 3 ou mais"}
      </p>
      <div className="grid grid-cols-[1fr_5rem] items-center gap-x-3 gap-y-2">
        {CHAVES_NOTA.map((k) => (
          <label key={k} className="contents text-sm text-slate-700">
            <span>
              {rotuloNota(k, comp)}
              {comp.criticas.includes(k) && <span className="text-rose-600"> *</span>}
            </span>
            <Selecao
              name={`nota_${k}`}
              disabled={somenteLeitura}
              value={valores[k] ? String(valores[k]) : ""}
              onChange={(e) => setValores((v) => ({ ...v, [k]: e.target.value ? Number(e.target.value) : undefined }))}
            >
              <option value="">—</option>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Selecao>
          </label>
        ))}
      </div>
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
        {s ? (
          <>
            Média {formatarMedia(s.media)} · regra do kit sugere <b className={cor}>{s.sugestao}</b>. A decisão é sua, ao mudar a etapa.
          </>
        ) : (
          <span className="text-slate-500">Preencha as 5 notas para ver a sugestão da regra do kit.</span>
        )}
      </p>
      <Campo rotulo="Observações da avaliação" nome="observacao_ficha">
        <AreaTexto id="observacao_ficha" name="observacao_ficha" rows={2} className="min-h-0" defaultValue={observacao ?? ""} disabled={somenteLeitura} />
      </Campo>
      {!somenteLeitura && (
        <div className="flex justify-end">
          <BotaoEnviar pendente={pendente}>Salvar ficha</BotaoEnviar>
        </div>
      )}
    </form>
  );
}
