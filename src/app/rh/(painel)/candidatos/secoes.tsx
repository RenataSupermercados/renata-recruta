import { CalendarPlus, Download, MessageCircle, Sparkles } from "lucide-react";
import { Selo, type CorSelo } from "@/components/ui/basicos";
import { BotaoAcao, FormularioAgendar, LinkAgendamento } from "@/components/rh/entrevista-componentes";
import { supabaseServidor } from "@/lib/supabase/server";
import { formatarDataHora } from "@/lib/texto";
import { iaConfigurada } from "@/lib/ia";
import { MODALIDADES, STATUS_ENTREVISTA, dataPorExtenso, hora, linkGoogleAgenda, linkWhatsApp, preencherMensagem, type StatusEntrevista } from "@/lib/entrevistas";
import { analisarCurriculo, agendarEntrevista, gerarLinkAgendamento } from "./acoes";
import { atualizarEntrevista } from "../entrevistas/acoes";

const SITUACAO: Record<string, { rotulo: string; classe: string }> = {
  atende: { rotulo: "Atende", classe: "text-emerald-700" },
  parcial: { rotulo: "Parcial", classe: "text-amber-700" },
  nao_identificado: { rotulo: "Não identificado", classe: "text-slate-500" },
};

type Analise = {
  id: string;
  status: string;
  nota: number | null;
  resumo: string | null;
  criterios: { criterio: string; situacao: string; evidencia: string }[];
  pontos_atencao: string[];
  perguntas: string[];
  alerta_eliminatorio: boolean;
  erro: string | null;
  modelo: string | null;
  criado_em: string;
};

/** Análise iniciada há menos de 10 minutos (depois disso, considera que parou e permite tentar de novo). */
function emAndamento(iso: string) {
  return new Date().getTime() - new Date(iso).getTime() < 10 * 60 * 1000;
}

/** Etiqueta amarela da nota da IA (0 a 100). */
export function EtiquetaIA({ nota }: { nota: number }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-300 ring-inset" title="Nota de apoio da IA, de 0 a 100. Não decide nada.">
      <Sparkles className="size-3" aria-hidden /> IA {nota}
    </span>
  );
}

export async function SecaoAnalise({ candidaturaId, curriculoId, podeEditar, veCurriculo }: { candidaturaId: string; curriculoId: string | null; podeEditar: boolean; veCurriculo: boolean }) {
  const db = await supabaseServidor();
  const [{ data: analises }, { data: cv }] = await Promise.all([
    db.from("analises_ia").select("id, status, nota, resumo, criterios, pontos_atencao, perguntas, alerta_eliminatorio, erro, modelo, criado_em").eq("candidatura_id", candidaturaId).order("criado_em", { ascending: false }).limit(1),
    curriculoId && veCurriculo ? db.from("curriculos").select("status_extracao, erro_extracao, texto_extraido").eq("id", curriculoId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const a = (analises?.[0] ?? null) as Analise | null;
  const comIa = iaConfigurada();
  const processando = a?.status === "processando" && emAndamento(a.criado_em);
  const c = cv as { status_extracao: string; erro_extracao: string | null; texto_extraido: string | null } | null;

  return (
    <div className="space-y-3 text-sm">
      {!comIa && (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-600">
          A análise por IA ainda não está ligada: falta colocar a chave da IA na hospedagem. Enquanto isso, o sistema já lê o currículo e permite buscar por palavra na fila.
        </p>
      )}
      {a?.status === "concluida" && (
        <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/40 p-3">
          <div className="flex flex-wrap items-center gap-2">
            {a.nota !== null && <EtiquetaIA nota={a.nota} />}
            {a.alerta_eliminatorio && <Selo cor="rose">Confira critério eliminatório</Selo>}
            <span className="text-xs text-slate-500">Análise de apoio em {formatarDataHora(a.criado_em)}. A decisão é sua.</span>
          </div>
          {a.resumo && <p className="text-slate-800">{a.resumo}</p>}
          {a.criterios.length > 0 && (
            <ul className="space-y-1.5">
              {a.criterios.map((k, i) => (
                <li key={i}>
                  <span className={`font-medium ${SITUACAO[k.situacao]?.classe ?? ""}`}>{SITUACAO[k.situacao]?.rotulo ?? k.situacao}</span> · {k.criterio}
                  {k.evidencia && <span className="block text-xs text-slate-500">“{k.evidencia}”</span>}
                </li>
              ))}
            </ul>
          )}
          {a.pontos_atencao.length > 0 && (
            <div>
              <p className="font-medium text-slate-700">Confirmar na entrevista</p>
              <ul className="list-disc pl-5 text-slate-700">
                {a.pontos_atencao.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          {a.perguntas.length > 0 && (
            <details>
              <summary className="cursor-pointer font-medium text-marca-800">Perguntas sugeridas para a entrevista</summary>
              <ol className="mt-1 list-decimal pl-5 text-slate-700">
                {a.perguntas.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ol>
            </details>
          )}
        </div>
      )}
      {a?.status === "erro" && <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800">Última tentativa de análise falhou: {a.erro}</p>}
      {processando && <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-600">Análise em andamento. Atualize a página em instantes.</p>}

      {c && c.status_extracao === "erro" && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
          <span className="font-medium">Leitura manual.</span> {c.erro_extracao} Para proteger os dados pessoais, este arquivo não é enviado à IA: abra o currículo e avalie você mesmo.
        </p>
      )}
      {c?.texto_extraido && (
        <details>
          <summary className="cursor-pointer text-marca-800">Ver o texto do currículo</summary>
          <pre className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-xs text-slate-700">{c.texto_extraido}</pre>
        </details>
      )}

      {podeEditar && curriculoId && !processando && (
        <BotaoAcao acao={analisarCurriculo.bind(null, candidaturaId)} textoEnviando={comIa ? "Analisando… (até 1 minuto)" : "Lendo…"}>
          <Sparkles className="size-4" aria-hidden />
          {c?.status_extracao === "erro"
            ? "Tentar ler o arquivo de novo"
            : comIa
              ? a?.status === "concluida"
                ? "Analisar de novo com IA"
                : "Analisar com IA"
              : c?.texto_extraido
                ? "Ler o currículo de novo"
                : "Ler o currículo"}
        </BotaoAcao>
      )}
    </div>
  );
}

type Entrevista = { id: string; inicio: string; fim: string; local: string | null; modalidade: string; status: StatusEntrevista; origem: string; observacao: string | null };

export async function SecaoEntrevista({
  candidaturaId,
  vagaId,
  podeEditar,
  veContato,
  telefone,
  nome,
  cargo,
  cfg,
}: {
  candidaturaId: string;
  vagaId: string;
  podeEditar: boolean;
  veContato: boolean;
  telefone: string | null;
  nome: string;
  cargo: string;
  cfg: Record<string, string>;
}) {
  const db = await supabaseServidor();
  const [{ data: ents }, { data: hs }, { data: ocup }] = await Promise.all([
    db.from("entrevistas").select("id, inicio, fim, local, modalidade, status, origem, observacao").eq("candidatura_id", candidaturaId).order("inicio", { ascending: false }).limit(10),
    db.from("entrevista_horarios").select("id, inicio, local").eq("vaga_id", vagaId).gt("inicio", new Date().toISOString()).order("inicio").limit(300),
    db.from("entrevistas").select("horario_id").in("status", ["agendada", "confirmada", "realizada", "faltou"]).not("horario_id", "is", null).gt("inicio", new Date().toISOString()),
  ]);
  const lista = (ents ?? []) as Entrevista[];
  const ativa = lista.find((e) => e.status === "agendada" || e.status === "confirmada");
  const ocupados = new Set((ocup ?? []).map((o) => o.horario_id as string));
  const livres = (hs ?? []).filter((h) => !ocupados.has(h.id)).map((h) => ({ id: h.id, rotulo: `${dataPorExtenso(h.inicio)} às ${hora(h.inicio)}${h.local ? ` · ${h.local}` : ""}` }));
  const primeiroNome = nome.split(" ")[0];
  const endereco = cfg["entrevista.endereco"] ?? "";

  let whatsConfirmacao: string | null = null;
  let google: string | null = null;
  if (ativa) {
    const local = ativa.local ?? endereco;
    if (veContato && telefone && cfg["whatsapp.msg_entrevista"]) {
      whatsConfirmacao = linkWhatsApp(telefone, preencherMensagem(cfg["whatsapp.msg_entrevista"], { nome: primeiroNome, cargo, data: dataPorExtenso(ativa.inicio), hora: hora(ativa.inicio), endereco: local }));
    }
    google = linkGoogleAgenda({ titulo: `Entrevista: ${nome} (${cargo})`, inicio: ativa.inicio, fim: ativa.fim, local, detalhes: "Renata Supermercados · Recrutamento e Seleção" });
  }

  return (
    <div className="space-y-3 text-sm">
      {ativa ? (
        <div className="space-y-2 rounded-lg border border-slate-200 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Selo cor={STATUS_ENTREVISTA[ativa.status].cor as CorSelo}>{STATUS_ENTREVISTA[ativa.status].rotulo}</Selo>
            <span className="font-medium text-slate-900">
              {dataPorExtenso(ativa.inicio)}, {hora(ativa.inicio)} às {hora(ativa.fim)}
            </span>
          </div>
          <p className="text-slate-600">
            {MODALIDADES[ativa.modalidade as keyof typeof MODALIDADES] ?? ativa.modalidade}
            {ativa.local || endereco ? ` · ${ativa.local ?? endereco}` : ""}
            {ativa.origem === "candidato" ? " · horário escolhido pelo candidato" : ""}
          </p>
          {ativa.observacao && <p className="text-slate-600">{ativa.observacao}</p>}
          <div className="flex flex-wrap gap-2">
            {whatsConfirmacao && (
              <a href={whatsConfirmacao} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-700">
                <MessageCircle className="size-4" /> Confirmar pelo WhatsApp
              </a>
            )}
            {google && (
              <a href={google} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">
                <CalendarPlus className="size-4" /> Google Agenda
              </a>
            )}
            <a href={`/rh/entrevistas/${ativa.id}/ics`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <Download className="size-4" /> Outlook / celular (.ics)
            </a>
          </div>
          {podeEditar && (
            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-2">
              {ativa.status === "agendada" && <BotaoAcao acao={atualizarEntrevista.bind(null, ativa.id, "confirmada")}>Confirmou presença</BotaoAcao>}
              <BotaoAcao acao={atualizarEntrevista.bind(null, ativa.id, "realizada")} variante="primario">
                Entrevista realizada
              </BotaoAcao>
              <BotaoAcao acao={atualizarEntrevista.bind(null, ativa.id, "faltou")} pergunta="Registrar que não compareceu?">
                Não compareceu
              </BotaoAcao>
              <BotaoAcao acao={atualizarEntrevista.bind(null, ativa.id, "cancelada")} variante="fantasma" pergunta="Cancelar esta entrevista?">
                Cancelar
              </BotaoAcao>
            </div>
          )}
        </div>
      ) : (
        <p className="text-slate-600">{lista.length ? "Nenhuma entrevista marcada agora. Histórico abaixo." : "Nenhuma entrevista marcada."}</p>
      )}

      {podeEditar && (
        <>
          <LinkAgendamento
            acao={gerarLinkAgendamento.bind(null, candidaturaId)}
            telefone={veContato ? telefone : null}
            modelo={cfg["whatsapp.msg_convite_entrevista"] ?? "Olá, {nome}! Escolha o horário da sua entrevista para a vaga de {cargo}: {link}"}
            dados={{ nome: primeiroNome, cargo }}
          />
          <details open={!ativa && livres.length > 0}>
            <summary className="cursor-pointer font-medium text-marca-800">{ativa ? "Remarcar" : "Agendar eu mesmo"}</summary>
            <div className="mt-2">
              <FormularioAgendar
                acao={agendarEntrevista.bind(null, candidaturaId)}
                horarios={livres}
                localPadrao={endereco}
                duracaoPadrao={Number(cfg["entrevista.duracao_min"]) || 30}
                remarcar={Boolean(ativa)}
              />
            </div>
          </details>
        </>
      )}

      {lista.filter((e) => e !== ativa).length > 0 && (
        <ul className="space-y-1 text-xs text-slate-500">
          {lista
            .filter((e) => e !== ativa)
            .map((e) => (
              <li key={e.id}>
                {formatarDataHora(e.inicio)} · {STATUS_ENTREVISTA[e.status]?.rotulo ?? e.status}
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
