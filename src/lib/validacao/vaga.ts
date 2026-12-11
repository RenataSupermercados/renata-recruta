import { z } from "zod";
import { checkbox, textoObrigatorio, textoOpcional, uuidOpcional } from "./comum";

export const TIPOS_CONTRATACAO = {
  clt: "CLT",
  temporario: "Temporário",
  intermitente: "Intermitente",
  estagio: "Estágio",
  jovem_aprendiz: "Jovem Aprendiz",
  pj: "PJ",
  outro: "Outro",
} as const;

export const STATUS_VAGA = {
  rascunho: "Rascunho",
  aguardando_aprovacao: "Aguardando aprovação",
  aberta: "Aberta",
  em_recrutamento: "Em recrutamento",
  em_entrevistas: "Em fase de entrevistas",
  pausada: "Pausada",
  preenchida: "Preenchida",
  cancelada: "Cancelada",
  encerrada: "Encerrada",
} as const;
export type StatusVaga = keyof typeof STATUS_VAGA;

/** Transições oferecidas na interface (o banco aplica a mesma regra). */
export const TRANSICOES: Record<StatusVaga, StatusVaga[]> = {
  rascunho: ["aguardando_aprovacao", "aberta", "cancelada"],
  aguardando_aprovacao: ["rascunho", "aberta", "cancelada"],
  aberta: ["em_recrutamento", "em_entrevistas", "pausada", "preenchida", "cancelada", "encerrada"],
  em_recrutamento: ["aberta", "em_entrevistas", "pausada", "preenchida", "cancelada", "encerrada"],
  em_entrevistas: ["aberta", "em_recrutamento", "pausada", "preenchida", "cancelada", "encerrada"],
  pausada: ["aberta", "em_recrutamento", "em_entrevistas", "cancelada", "encerrada"],
  preenchida: ["encerrada", "em_recrutamento"],
  cancelada: [],
  encerrada: [],
};
export const STATUS_EXIGE_MOTIVO: StatusVaga[] = ["pausada", "cancelada", "encerrada"];
export const STATUS_PUBLICADOS: StatusVaga[] = ["aberta", "em_recrutamento", "em_entrevistas"];

export const TIPOS_CRITERIO = {
  eliminatorio: "Eliminatório objetivo",
  obrigatorio: "Requisito obrigatório",
  desejavel: "Requisito desejável",
  experiencia: "Experiência relevante",
  competencia_tecnica: "Competência técnica",
  competencia_profissional: "Competência profissional",
} as const;
export type TipoCriterio = keyof typeof TIPOS_CRITERIO;

const data = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida.");

export const vagaSchema = z
  .object({
    titulo: textoObrigatorio(3, 120, "Título da vaga"),
    cargo_id: z.uuid("Selecione o cargo."),
    unidade_id: z.uuid("Selecione a unidade."),
    departamento_id: uuidOpcional,
    quantidade: z.coerce.number({ error: "Informe a quantidade." }).int().min(1, "Mínimo 1.").max(500),
    gestor_id: uuidOpcional,
    recrutador_id: uuidOpcional,
    data_abertura: data.refine((v) => v !== null, "Informe a data de abertura."),
    data_encerramento: data,
    tipo_contratacao: z.enum(Object.keys(TIPOS_CONTRATACAO) as [keyof typeof TIPOS_CONTRATACAO]),
    jornada: textoOpcional(120),
    horario: textoOpcional(200),
    escala: textoOpcional(120),
    salario: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? Number(v.replace(/\./g, "").replace(",", ".")) : null))
      .refine((v) => v === null || (Number.isFinite(v) && v >= 0), "Salário inválido."),
    salario_divulgar: checkbox,
    beneficios: textoOpcional(2000),
    requisitos_obrigatorios: textoOpcional(4000),
    requisitos_desejaveis: textoOpcional(4000),
    experiencia: textoOpcional(2000),
    escolaridade: textoOpcional(200),
    conhecimentos: textoOpcional(2000),
    atividades: textoOpcional(4000),
    descricao: textoOpcional(6000),
    motivo: textoOpcional(120),
    substitui: textoOpcional(120),
    solicitante: textoOpcional(120),
    aprovado_por: textoOpcional(120),
    data_requisicao: data,
    data_aprovacao: data,
    data_integracao: data,
    data_fechamento: data,
  })
  .refine((v) => !v.data_encerramento || !v.data_abertura || v.data_encerramento >= v.data_abertura, {
    path: ["data_encerramento"],
    message: "O prazo de encerramento deve ser depois da abertura.",
  })
  .refine((v) => !v.data_aprovacao || !v.data_requisicao || v.data_aprovacao >= v.data_requisicao, {
    path: ["data_aprovacao"],
    message: "A aprovação deve ser no dia da requisição ou depois.",
  })
  .refine((v) => !v.data_fechamento || v.data_fechamento >= (v.data_aprovacao ?? v.data_abertura ?? ""), {
    path: ["data_fechamento"],
    message: "A proposta aceita deve ser depois da aprovação da vaga.",
  })
  .refine((v) => !v.salario_divulgar || v.salario !== null, {
    path: ["salario"],
    message: "Informe o salário para divulgá-lo.",
  });

export const criterioSchema = z
  .object({
    nome: textoObrigatorio(2, 160, "Nome do critério"),
    tipo: z.enum(Object.keys(TIPOS_CRITERIO) as [TipoCriterio]),
    peso: z.coerce.number().int().min(0).max(100),
    descricao: textoOpcional(1000),
    justificativa_legal: textoOpcional(1000),
  })
  .superRefine((c, ctx) => {
    if (c.tipo === "eliminatorio") {
      if (c.peso !== 0) ctx.addIssue({ code: "custom", path: ["peso"], message: "Critério eliminatório não tem peso." });
      if (!c.justificativa_legal)
        ctx.addIssue({
          code: "custom",
          path: ["justificativa_legal"],
          message: "Explique por que o critério eliminatório é legalmente justificável (ex.: CNH exigida por lei para a função).",
        });
    }
  });

export const criteriosSchema = z.array(criterioSchema).max(30, "Use no máximo 30 critérios.");

export function somaPesos(criterios: { tipo: string; peso: number }[]): number {
  return criterios.filter((c) => c.tipo !== "eliminatorio").reduce((s, c) => s + (Number(c.peso) || 0), 0);
}
