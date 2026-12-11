/**
 * Cálculo dos indicadores de Recrutamento e Seleção.
 * Funções puras: recebem as linhas reais lidas do banco (já filtradas pela permissão do usuário)
 * e nunca inventam valores. Quando não há dado suficiente, devolvem null ("Sem dados").
 */
import { STATUS_PUBLICADOS, type StatusVaga } from "@/lib/validacao/vaga";

export const PERIODOS = { "30": "Últimos 30 dias", "90": "Últimos 90 dias", "365": "Últimos 12 meses", tudo: "Desde o início" } as const;
export type Periodo = keyof typeof PERIODOS;

export type VagaIndicador = {
  id: string;
  titulo: string;
  status: StatusVaga;
  quantidade: number;
  unidade: string | null;
  data_abertura: string;
  publicada_em: string | null;
  preenchida_em: string | null;
};

export type CandidaturaIndicador = {
  vaga_id: string;
  origem: string;
  recebida_em: string;
  primeira_analise_em: string | null;
  etapa: { nome: string; tipo: string; ordem: number } | null;
};

const DIA_MS = 86_400_000;

/** Início do período em ISO, ou null para "desde o início". */
export function inicioPeriodo(periodo: Periodo, agora = Date.now()): string | null {
  return periodo === "tudo" ? null : new Date(agora - Number(periodo) * DIA_MS).toISOString();
}

function noPeriodo(instante: string | null, inicio: string | null): boolean {
  if (!instante) return false;
  return inicio === null || new Date(instante).getTime() >= new Date(inicio).getTime();
}

function media(valores: number[]): number | null {
  if (valores.length === 0) return null;
  return valores.reduce((a, b) => a + b, 0) / valores.length;
}

/** Conta ocorrências por chave e ordena da maior para a menor. */
export function agrupar<T>(itens: T[], chave: (item: T) => string): { rotulo: string; total: number }[] {
  const mapa = new Map<string, number>();
  for (const i of itens) mapa.set(chave(i), (mapa.get(chave(i)) ?? 0) + 1);
  return [...mapa.entries()].map(([rotulo, total]) => ({ rotulo, total })).sort((a, b) => b.total - a.total || a.rotulo.localeCompare(b.rotulo, "pt-BR"));
}

const NOME_ORIGEM: Record<string, string> = { site: "Site Trabalhe Conosco" };

export function calcularIndicadores(vagas: VagaIndicador[], candidaturasPeriodo: CandidaturaIndicador[], inicio: string | null) {
  const abertas = vagas.filter((v) => STATUS_PUBLICADOS.includes(v.status));
  const preenchidas = vagas.filter((v) => v.status === "preenchida" && noPeriodo(v.preenchida_em, inicio));

  // Tempo para preencher: da publicação (ou abertura) até a vaga ser marcada como preenchida.
  const diasParaPreencher = preenchidas.map((v) => {
    const inicioVaga = v.publicada_em ?? `${v.data_abertura}T00:00:00-03:00`;
    return Math.max(0, (new Date(v.preenchida_em!).getTime() - new Date(inicioVaga).getTime()) / DIA_MS);
  });

  // Tempo até a primeira análise do RH (registrado a partir da triagem, Fase 2).
  const horasAteAnalise = candidaturasPeriodo
    .filter((c) => c.primeira_analise_em)
    .map((c) => Math.max(0, (new Date(c.primeira_analise_em!).getTime() - new Date(c.recebida_em).getTime()) / 3_600_000));

  const vagaPorId = new Map(vagas.map((v) => [v.id, v]));
  const vagasComCandidatura = new Set(candidaturasPeriodo.map((c) => c.vaga_id));
  const contratadas = candidaturasPeriodo.filter((c) => c.etapa?.tipo === "contratado").length;

  // Funil: candidaturas do período por etapa atual, na ordem das etapas.
  const etapas = new Map<string, { rotulo: string; ordem: number; total: number }>();
  for (const c of candidaturasPeriodo) {
    const nome = c.etapa?.nome ?? "Sem etapa";
    const atual = etapas.get(nome) ?? { rotulo: nome, ordem: c.etapa?.ordem ?? 999, total: 0 };
    atual.total += 1;
    etapas.set(nome, atual);
  }

  return {
    vagasAbertas: abertas.length,
    posicoesAbertas: abertas.reduce((s, v) => s + v.quantidade, 0),
    candidaturas: candidaturasPeriodo.length,
    mediaPorVaga: vagasComCandidatura.size ? candidaturasPeriodo.length / vagasComCandidatura.size : null,
    vagasPreenchidas: preenchidas.length,
    mediaDiasParaPreencher: media(diasParaPreencher),
    mediaHorasAteAnalise: media(horasAteAnalise),
    contratacoes: contratadas,
    taxaContratacao: candidaturasPeriodo.length ? contratadas / candidaturasPeriodo.length : null,
    porEtapa: [...etapas.values()].sort((a, b) => a.ordem - b.ordem).map(({ rotulo, total }) => ({ rotulo, total })),
    porUnidade: agrupar(candidaturasPeriodo, (c) => vagaPorId.get(c.vaga_id)?.unidade ?? "Unidade não informada"),
    porVaga: agrupar(candidaturasPeriodo, (c) => c.vaga_id).map(({ rotulo, total }) => ({ vaga: vagaPorId.get(rotulo) ?? null, vagaId: rotulo, total })),
    porOrigem: agrupar(candidaturasPeriodo, (c) => NOME_ORIGEM[c.origem] ?? c.origem),
    porStatus: agrupar(vagas, (v) => v.status) as { rotulo: StatusVaga; total: number }[],
  };
}

export function formatarNumero(valor: number | null, casas = 0): string {
  if (valor === null) return "Sem dados";
  return valor.toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: 0 });
}

export function formatarDuracaoHoras(horas: number | null): string {
  if (horas === null) return "Sem dados";
  if (horas < 24) return `${formatarNumero(horas, 1)} h`;
  return `${formatarNumero(horas / 24, 1)} dias`;
}
