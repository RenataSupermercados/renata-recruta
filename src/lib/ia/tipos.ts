import { z } from "zod";

export const VERSAO_PROMPT = "analise-curriculo-v1";

export const SITUACOES = ["atende", "parcial", "nao_identificado"] as const;
export type Situacao = (typeof SITUACOES)[number];

/** Saída estruturada pedida à IA (validada antes de gravar). */
export const respostaAnaliseSchema = z.object({
  resumo: z.string().describe("Resumo profissional em 2 a 3 frases, em português, sem dados pessoais."),
  criterios: z
    .array(
      z.object({
        criterio: z.string().describe("Nome do critério exatamente como veio na lista."),
        situacao: z.enum(SITUACOES),
        evidencia: z.string().describe("Trecho curto do currículo que comprova, ou vazio se não identificado."),
      }),
    )
    .describe("Um item para cada critério informado, na mesma ordem."),
  nota_geral: z.number().int().min(0).max(100).describe("Aderência geral à vaga de 0 a 100 (usada só quando a vaga não tem pesos)."),
  pontos_atencao: z.array(z.string()).describe("Até 4 pontos a confirmar na entrevista (lacunas, informações confusas)."),
  perguntas: z.array(z.string()).describe("Até 5 perguntas objetivas para a entrevista, baseadas no currículo e na vaga."),
});
export type RespostaAnalise = z.infer<typeof respostaAnaliseSchema>;

export type CriterioVaga = { nome: string; tipo: string; peso: number; descricao: string | null };

export type EntradaAnalise = {
  vaga: {
    titulo: string;
    cargo: string;
    requisitos_obrigatorios: string | null;
    requisitos_desejaveis: string | null;
    experiencia: string | null;
    escolaridade: string | null;
    conhecimentos: string | null;
    atividades: string | null;
  };
  criterios: CriterioVaga[];
  formulario: Record<string, string>;
  /** Texto já anonimizado. */
  curriculoTexto: string | null;
  /** PDF sem texto (digitalizado): enviado como documento quando não há texto. */
  curriculoPdfBase64?: string | null;
};

export interface ProvedorIA {
  nome: string;
  modelo: string;
  analisar(entrada: EntradaAnalise): Promise<RespostaAnalise>;
}

export class ErroIA extends Error {}

/** Nota final: pelos pesos dos critérios (atende = 100%, parcial = 50%); sem pesos, usa a nota geral da IA. */
export function calcularNota(criterios: CriterioVaga[], resp: RespostaAnalise): { nota: number; alertaEliminatorio: boolean } {
  const situacaoDe = (nome: string, i: number) => (resp.criterios.find((c) => normalizar(c.criterio) === normalizar(nome)) ?? resp.criterios[i])?.situacao;
  const comPeso = criterios.filter((c) => c.peso > 0);
  const total = comPeso.reduce((s, c) => s + c.peso, 0);
  let nota = resp.nota_geral;
  if (total > 0) {
    const pontos = criterios.reduce((s, c, i) => {
      if (c.peso <= 0) return s;
      const sit = situacaoDe(c.nome, i);
      return s + c.peso * (sit === "atende" ? 1 : sit === "parcial" ? 0.5 : 0);
    }, 0);
    nota = Math.round((pontos / total) * 100);
  }
  const alertaEliminatorio = criterios.some((c, i) => c.tipo === "eliminatorio" && situacaoDe(c.nome, i) !== "atende");
  return { nota: Math.max(0, Math.min(100, nota)), alertaEliminatorio };
}

function normalizar(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}
