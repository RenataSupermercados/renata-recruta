"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { useFormulario } from "@/components/ui/use-formulario";
import { MensagemAcao } from "@/components/ui/mensagem-acao";
import { AreaTexto, Campo, Entrada, Selecao } from "@/components/ui/campos";
import { BotaoEnviar } from "@/components/ui/enviar";
import { Botao } from "@/components/ui/button";
import type { EstadoAcao } from "@/lib/estado-acao";
import { linkWhatsApp, preencherMensagem } from "@/lib/entrevistas";

type Acao = (e: EstadoAcao, fd: FormData) => Promise<EstadoAcao>;

/** Um botão que dispara uma ação e mostra o resultado logo abaixo. */
export function BotaoAcao({
  acao,
  children,
  variante = "secundario",
  textoEnviando = "Aguarde…",
  pergunta,
}: {
  acao: Acao;
  children: ReactNode;
  variante?: "primario" | "secundario" | "fantasma" | "perigo";
  textoEnviando?: string;
  /** Pede confirmação antes (sem janela do navegador). */
  pergunta?: string;
}) {
  const { estado, aoEnviar, pendente } = useFormulario(acao);
  const [confirmando, setConfirmando] = useState(false);
  if (pergunta && confirmando && !pendente && !estado.mensagem) {
    return (
      <form onSubmit={aoEnviar} className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-700">{pergunta}</span>
        <BotaoEnviar pendente={pendente} tamanho="sm" variante={variante}>
          Sim
        </BotaoEnviar>
        <Botao type="button" tamanho="sm" variante="fantasma" onClick={() => setConfirmando(false)}>
          Não
        </Botao>
      </form>
    );
  }
  return (
    <form
      onSubmit={(ev) => {
        if (pergunta && !confirmando) {
          ev.preventDefault();
          setConfirmando(true);
          return;
        }
        aoEnviar(ev);
      }}
      className="space-y-2"
    >
      <BotaoEnviar pendente={pendente} tamanho="sm" variante={variante} textoEnviando={textoEnviando}>
        {children}
      </BotaoEnviar>
      <MensagemAcao estado={estado} />
    </form>
  );
}

export type OpcaoHorario = { id: string; rotulo: string };

/** Agenda a entrevista: horário livre da vaga ou data/hora escolhida pelo RH. */
export function FormularioAgendar({
  acao,
  horarios,
  localPadrao,
  duracaoPadrao,
  remarcar,
}: {
  acao: Acao;
  horarios: OpcaoHorario[];
  localPadrao: string;
  duracaoPadrao: number;
  remarcar: boolean;
}) {
  const { estado, aoEnviar, pendente } = useFormulario(acao);
  const [escolha, setEscolha] = useState(horarios[0]?.id ?? "outro");
  return (
    <form onSubmit={aoEnviar} className="space-y-3" noValidate>
      <MensagemAcao estado={estado} />
      <Campo rotulo="Horário" nome="horario_id" ajuda={horarios.length ? "Horários livres desta vaga." : "Esta vaga ainda não tem horários abertos (crie em Entrevistas)."}>
        <Selecao id="horario_id" name="horario_id" value={escolha} onChange={(e) => setEscolha(e.target.value)}>
          {horarios.map((h) => (
            <option key={h.id} value={h.id}>
              {h.rotulo}
            </option>
          ))}
          <option value="outro">Outro dia e hora…</option>
        </Selecao>
      </Campo>
      {escolha === "outro" && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Dia" nome="data" erros={estado.erros?.data}>
            <Entrada id="data" name="data" type="date" />
          </Campo>
          <Campo rotulo="Hora" nome="hora">
            <Entrada id="hora" name="hora" type="time" step={300} />
          </Campo>
          <Campo rotulo="Duração (min)" nome="duracao">
            <Entrada id="duracao" name="duracao" type="number" min={10} max={240} step={5} defaultValue={duracaoPadrao} />
          </Campo>
          <Campo rotulo="Local" nome="local" className="sm:col-span-2">
            <Entrada id="local" name="local" defaultValue={localPadrao} maxLength={200} />
          </Campo>
          <Campo rotulo="Modalidade" nome="modalidade">
            <Selecao id="modalidade" name="modalidade" defaultValue="presencial">
              <option value="presencial">Presencial</option>
              <option value="online">Online</option>
              <option value="telefone">Por telefone</option>
            </Selecao>
          </Campo>
        </div>
      )}
      <Campo rotulo="Observação" nome="observacao_agenda">
        <AreaTexto id="observacao_agenda" name="observacao" rows={2} className="min-h-0" placeholder="Ex.: trazer carteira de trabalho." />
      </Campo>
      <div className="flex justify-end">
        <BotaoEnviar pendente={pendente}>{remarcar ? "Remarcar entrevista" : "Agendar entrevista"}</BotaoEnviar>
      </div>
    </form>
  );
}

/** Gera o link de agendamento e prepara a mensagem de WhatsApp com ele. */
export function LinkAgendamento({ acao, telefone, modelo, dados }: { acao: Acao; telefone: string | null; modelo: string; dados: Record<string, string> }) {
  const { estado, aoEnviar, pendente } = useFormulario(acao);
  const [copiado, setCopiado] = useState(false);
  const link = estado.ok ? estado.dados?.link : undefined;
  const whats = link && telefone ? linkWhatsApp(telefone, preencherMensagem(modelo, { ...dados, link })) : null;
  return (
    <div className="space-y-2">
      <form onSubmit={aoEnviar}>
        <BotaoEnviar pendente={pendente} tamanho="sm" variante="secundario" textoEnviando="Gerando…">
          {link ? "Gerar outro link" : "Gerar link para o candidato escolher o horário"}
        </BotaoEnviar>
      </form>
      <MensagemAcao estado={estado} />
      {link && (
        <div className="flex flex-wrap gap-2">
          <input readOnly value={link} aria-label="Link de agendamento" className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-700" onFocus={(e) => e.currentTarget.select()} />
          <Botao
            type="button"
            tamanho="sm"
            variante="secundario"
            onClick={async () => {
              await navigator.clipboard.writeText(link);
              setCopiado(true);
              setTimeout(() => setCopiado(false), 2500);
            }}
          >
            {copiado ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {copiado ? "Copiado" : "Copiar"}
          </Botao>
          {whats && (
            <a href={whats} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-700">
              <MessageCircle className="size-4" /> Enviar pelo WhatsApp
            </a>
          )}
        </div>
      )}
    </div>
  );
}

/** Abre horários de entrevista de um dia para uma vaga. */
export function FormularioHorarios({
  acao,
  vagas,
  vagaPadrao,
  janelasPadrao,
  duracaoPadrao,
  localPadrao,
}: {
  acao: Acao;
  vagas: { id: string; rotulo: string }[];
  vagaPadrao?: string;
  janelasPadrao: string[];
  duracaoPadrao: number;
  localPadrao: string;
}) {
  const { estado, aoEnviar, pendente } = useFormulario(acao);
  const e = estado.erros ?? {};
  return (
    <form onSubmit={aoEnviar} className="space-y-3" noValidate>
      <MensagemAcao estado={estado} />
      <div className="space-y-3">
        <Campo rotulo="Vaga" nome="vaga_id_h" erros={e.vaga_id}>
          <Selecao id="vaga_id_h" name="vaga_id" defaultValue={vagaPadrao}>
            {vagas.map((v) => (
              <option key={v.id} value={v.id}>
                {v.rotulo}
              </option>
            ))}
          </Selecao>
        </Campo>
        <Campo rotulo="Dia" nome="data_h" erros={e.data}>
          <Entrada id="data_h" name="data" type="date" />
        </Campo>
        <Campo rotulo="Janelas de horário (uma por linha)" nome="janelas_h" erros={e.janelas} ajuda="Ex.: 08:30-11:30. O padrão vem de Listas e mensagens.">
          <AreaTexto id="janelas_h" name="janelas" rows={2} className="min-h-0" defaultValue={janelasPadrao.join("\n")} />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Minutos cada" nome="duracao_h" erros={e.duracao}>
            <Entrada id="duracao_h" name="duracao" type="number" min={10} max={240} step={5} defaultValue={duracaoPadrao} />
          </Campo>
          <Campo rotulo="Modalidade" nome="modalidade_h" erros={e.modalidade}>
            <Selecao id="modalidade_h" name="modalidade" defaultValue="presencial">
              <option value="presencial">Presencial</option>
              <option value="online">Online</option>
              <option value="telefone">Por telefone</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Local" nome="local_h" className="col-span-2">
            <Entrada id="local_h" name="local" defaultValue={localPadrao} maxLength={200} />
          </Campo>
        </div>
      </div>
      <div className="flex justify-end">
        <BotaoEnviar pendente={pendente} textoEnviando="Criando…">
          Abrir horários
        </BotaoEnviar>
      </div>
    </form>
  );
}
